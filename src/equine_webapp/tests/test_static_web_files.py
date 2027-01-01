# Copyright (c) 2026 Massachusetts Institute of Technology
# SPDX-License-Identifier: MIT

def test_static_web_files(client):
    response = client.get("/")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text


    response = client.get("/dashboard")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/demo")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/download")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/model-summary-page")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/models")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/settings")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text

    response = client.get("/training")
    is_html_str(response.text)
    assert ">EQUINE Webapp</title>" in response.text


def test_an_address_without_a_page_opens_the_page_that_says_so(client):
    for address in ("/nothing-here", "/models/nothing-here"):
        response = client.get(address)
        is_html_str(response.text)
        assert response.status_code == 404 and "There is no page at this address" in response.text

    response = client.get("/nothing-here.js")
    assert response.status_code == 404 and "There is no page at this address" not in response.text


def is_html_str(text:str):
    assert text.startswith('<!DOCTYPE html><html lang="en">')
    assert text.endswith('</html>')