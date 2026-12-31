# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT
"""The files with pictures, videos and sound that people upload, alone or in .zip files"""
import math
import shutil
import tempfile
import zipfile
from collections import Counter
from contextlib import contextmanager
from pathlib import PurePosixPath

import av
import numpy as np
import torch
from PIL import Image, ImageOps

from equine_webapp.architectures import PADDING

FILE_TYPES = {
    "picture": (".bmp", ".gif", ".jpeg", ".jpg", ".png", ".tif", ".tiff", ".webp"),
    "video": (".avi", ".m4v", ".mkv", ".mov", ".mp4", ".mpeg", ".mpg", ".webm"),
    "sound": (".aac", ".aif", ".aiff", ".flac", ".m4a", ".mp3", ".ogg", ".opus", ".wav", ".wma"),
}
NAMES = {"picture": "pictures", "video": "videos", "sound": "recordings"}
MAX_SECONDS = 10 # of each recording
MAX_BYTES = 2 * 2**30 # of all the inputs of a model together
MAX_FILE_BYTES = 4 * 2**30 # of one file in a .zip file


def list_media(files, modality):
    """List the pictures, videos or recordings in uploaded files, given as pairs of a path and a name. Returns a path, the
    name inside a .zip file or None, and a name to show for each, and how many other files the .zip files hold."""
    found, others = [], 0
    for path, name in files:
        if not name.lower().endswith(".zip"):
            if not name.lower().endswith(FILE_TYPES[modality]):
                raise ValueError(f"'{name}' is no file with {NAMES[modality]} that the server can read. Upload {', '.join(FILE_TYPES[modality])} or .zip files.")
            found.append((path, None, name))
            continue
        try:
            with zipfile.ZipFile(path) as archive:
                members = sorted(member.filename for member in archive.infolist() if not member.is_dir() and not is_added_by_a_system(member.filename))
        except zipfile.BadZipFile as error:
            raise ValueError(f"'{name}' is not a readable .zip file: {error}") from error
        media = [member for member in members if member.lower().endswith(FILE_TYPES[modality])]
        if not media:
            raise ValueError(f"'{name}' has no {NAMES[modality]}. Put files such as {', '.join(FILE_TYPES[modality][:3])} in it.")
        found += [(path, member, f"{name}/{member}") for member in media]
        others += len(members) - len(media)
    return found, others


def is_added_by_a_system(member):
    """Whether macOS or Windows adds this file of a .zip file by itself"""
    path = PurePosixPath(member)
    return path.name.startswith(".") or path.parts[0] == "__MACOSX" or path.name.lower() in ("thumbs.db", "desktop.ini")


def get_classes(found, modality):
    """Get the class of each picture, video or recording: its first folder below those that all in its .zip file share."""
    for path, member, name in found:
        if member is None or len(PurePosixPath(member).parts) < 2:
            raise ValueError(f"'{name}' has no class. Put the {NAMES[modality]} of each class in a folder with the name of the class, and upload the folders in one .zip file.")
    classes = []
    for path in dict.fromkeys(path for path, _, _ in found):
        folders = [PurePosixPath(member).parts[:-1] for other, member, _ in found if other == path]
        names = [name for other, _, name in found if other == path]
        shared = 0
        while all(len(parts) > shared + 1 for parts in folders) and len({parts[shared] for parts in folders}) == 1:
            shared += 1
        if len({parts[shared] for parts in folders}) == 1: # those of one class, or some of them are beside the folders of the classes
            beside = [name for parts, name in zip(folders, names) if len(parts) == shared + 1]
            if len(beside) < len(names):
                raise ValueError(f"'{beside[0]}' is beside the folders of the classes. Put it in the folder with the name of its class.")
        classes += [parts[shared].strip() for parts in folders]
    return classes


def read_media(found, modality, reader, shape):
    """Read pictures, videos or recordings as a TransformersEncoder with this reader expects them. shape is that of one
    input."""
    most = MAX_BYTES // (math.prod(shape) * (2 if modality == "sound" else 1))
    if len(found) > most:
        raise ValueError(f"There are {len(found):,} {NAMES[modality]}, and at most {most:,} fit in the memory that the server uses for them. Upload fewer.")
    inputs = []
    archives = {}
    try:
        for path, member, name in found:
            try:
                if member is not None and path not in archives:
                    archives[path] = zipfile.ZipFile(path)
                with open(path, "rb") if member is None else extract(archives[path], member) as file:
                    inputs.append(READERS[modality](file, reader, shape))
            except (OSError, SyntaxError, RuntimeError, EOFError, ValueError, zipfile.BadZipFile, Image.DecompressionBombError, av.error.FFmpegError) as error:
                reason = error if type(error) is ValueError else "It is damaged, or not a file of the type in its name." # the libraries raise subclasses
                raise ValueError(f"The server cannot read '{name}'. {reason} Leave it out or save it again.") from error
    finally:
        for archive in archives.values():
            archive.close()
    return torch.stack(inputs)


@contextmanager
def extract(archive, member):
    """Open a copy of a file in a .zip file, which is in memory only if it is small."""
    if archive.getinfo(member).file_size > MAX_FILE_BYTES:
        raise ValueError(f"It is larger than {MAX_FILE_BYTES // 2**30} GB. Cut or shrink it.")
    with archive.open(member) as source, tempfile.SpooledTemporaryFile(2**26) as copy:
        shutil.copyfileobj(source, copy)
        copy.seek(0)
        yield copy


def read_picture(file, reader, shape):
    """Read a picture upright and in color, and cut it."""
    with Image.open(file) as picture:
        if picture.mode.startswith(("I", "F")):
            raise ValueError("It has more than 8 bits for each color. It needs 8.")
        return reader.cut(ImageOps.exif_transpose(picture).convert("RGB"))


def read_video(file, reader, shape):
    """Read frames at equal distances from the first to the last one of a video, upright, and cut them."""
    with av.open(file, "r") as video:
        if not video.streams.video:
            raise ValueError("It has no pictures.")
        count = sum(1 for packet in video.demux(video=0) if packet.size)
        video.seek(0)
        wanted = Counter(np.linspace(0, max(count - 1, 0), shape[0]).round().astype(int).tolist())
        frames = []
        for index, frame in enumerate(video.decode(video=0)):
            if index in wanted:
                last = reader.cut(frame.to_image().rotate(frame.rotation, expand=True))
                frames += [last] * wanted[index]
            if len(frames) == shape[0]:
                break
    if not frames:
        raise ValueError("It has no frames.")
    return torch.stack(frames + [frames[-1]] * (shape[0] - len(frames))) # a file can hold fewer frames than packets


def read_sound(file, reader, shape):
    """Read the first MAX_SECONDS seconds of a recording as 16-bit samples of one channel, at the rate of the encoder, with
    PADDING after them."""
    rate = reader.processor.sampling_rate
    parts, length = [], 0
    with av.open(file, "r") as recording:
        if not recording.streams.audio:
            raise ValueError("It has no sound.")
        resampler = av.AudioResampler(format="s16", layout="mono", rate=rate)
        for frame in recording.decode(audio=0):
            parts += [part.to_ndarray()[0] for part in resampler.resample(frame)]
            length = sum(map(len, parts))
            if length >= MAX_SECONDS * rate:
                break
        else:
            parts += [part.to_ndarray()[0] for part in resampler.resample(None)]
    samples = np.concatenate(parts or [np.zeros(0, np.int16)])[:MAX_SECONDS * rate]
    if not samples.any():
        raise ValueError("It is silent.")
    samples = np.maximum(samples, PADDING + 1)
    return torch.from_numpy(np.pad(samples, (0, shape[0] - len(samples)), constant_values=PADDING))


READERS = {"picture": read_picture, "video": read_video, "sound": read_sound}
