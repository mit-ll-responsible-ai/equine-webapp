// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT
import getClassAverageName from "@/utils/getClassAverageName"

export default function HowToReadPlots({modelType}: {modelType?: string}) {
  const average = getClassAverageName(modelType)
  return (
    <details className="mb-3">
      <summary>How to read this plot</summary>
      <ul>
        <li>The large purple dot, or the image in a purple frame, is the sample. The dot or the frame is filled if the verdict is &quot;Confident&quot;, half filled if it is &quot;Between classes&quot;, and hollow otherwise. The panel that describes it is on the left.</li>
        <li>The blue dots are training examples of the most likely class. The green dots, if there are any, are examples of the second most likely class. The shading shows where they are dense.</li>
        <li>A black dot with the name of a class is its {average}: the average of its training examples. If the plot has only one example of a class, that example is the {average}.{modelType === "EquineGP" && " It is there for orientation: the model does not use it."}</li>
        <li>If the samples are images or videos, the plot shows a small image, or the frame in the middle of the video, instead of a dot wherever it covers no other dot, image or name. Its frame has the color of the dot.</li>
        <li>The panel on the right shows the training example closest to the sample. Point at another dot or image, tap it, or move to it with the arrow keys to see that one instead. A ring marks it in the plot.</li>
        {modelType === "EquineGP"
          ? <li>The model compares samples in more than two dimensions. The plot draws every dot at its true distance from the sample in these dimensions, so the closest example in the plot is the closest one for the model. The distances between the other dots are only approximate, and the directions have no meaning: they can change when the plot shows other classes. The numbers on the axes have no unit.</li>
          : <li>The model compares samples in more than two dimensions, and the plot flattens them to two with PCA (principal component analysis). Dots that are close together are similar for the model, but the closest dot is often not the closest example. The numbers on the axes have no unit.</li>}
        <li>The verdict above the plot comes from the class confidence and the outlier score of the sample, not from its place in the plot.</li>
      </ul>
    </details>
  )
}
