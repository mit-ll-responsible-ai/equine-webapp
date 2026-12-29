// Copyright (c) 2026 Massachusetts Institute of Technology
// SPDX-License-Identifier: MIT

export default function HowToReadPlots() {
  return (
    <details className="mb-3">
      <summary>How to read these plots</summary>
      <ul>
        <li>The large purple dot is the sample. It is filled if the verdict is &quot;Confident&quot;, half filled if it is &quot;Between classes&quot;, and hollow otherwise. The panel that describes it is on the left.</li>
        <li>The other colored dots are training examples of the most likely class, or of the two most likely classes if the model is not confident. The shading shows where they are dense.</li>
        <li>A black dot is a prototype: the average of the training examples of its class.</li>
        <li>The panel on the right shows the training example closest to the sample. Point at another dot, or tap it, to see that one instead.</li>
        <li>The model compares samples in more than two dimensions, and the plot flattens them to two. Dots that are close together are similar for the model, but only approximately. The numbers on the axes have no unit.</li>
        <li>The verdict above each plot comes from the class confidence and the outlier score of the sample, not from its place in the plot.</li>
      </ul>
    </details>
  )
}
