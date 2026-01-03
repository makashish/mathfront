import React, { useState } from "react";
import { createWorker } from "tesseract.js";
import html2pdf from "html2pdf.js";
import "./App.css";

// Clean and normalize OCR input
const cleanInstructionText = (input) => {
  return input
    .toLowerCase()
    .replace(
      /(can you|could you|please|solve this|solve the sum|find the answer|evaluate this|evaluate|what is|what's|give me the answer to|calculate this|solve|compute|answer)/gi,
      ""
    )
    // Replace special math symbols
    .replace(/∫/g, "integrate")
    .replace(/√/g, "sqrt")
    .replace(/π/g, "pi")
    .replace(/∞/g, "oo")
    .replace(/∂/g, "diff")
    .replace(/d\/dx/g, "diff")
    .replace(/dx/g, "x")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/x(?=[\d(])/g, "*x") // Fix: 2x → 2*x
    .replace(/[^a-zA-Z0-9+\-*/^=().,[\]{}]/g, "") // allow valid symbols
    .replace(/\s+/g, "")
    .trim();
};

const App = () => {
  const [image, setImage] = useState(null);
  const [text, setText] = useState("");
  const [solution, setSolution] = useState("");
  const [loading, setLoading] = useState(false);

  const handleImageChange = (e) => {
    setImage(e.target.files[0]);
    setText("");
    setSolution("");
  };

  const recognizeAndSolve = async () => {
    if (!image) return;
    setLoading(true);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Convert to grayscale
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < imageData.data.length; i += 4) {
          const avg = (imageData.data[i] + imageData.data[i + 1] + imageData.data[i + 2]) / 3;
          imageData.data[i] = imageData.data[i + 1] = imageData.data[i + 2] = avg;
        }
        ctx.putImageData(imageData, 0, 0);

        // Tesseract OCR using v6
        const worker = await createWorker("eng");
        const {
          data: { text: ocrText },
        } = await worker.recognize(canvas);
        await worker.terminate();

        setText(ocrText);
        const cleaned = cleanInstructionText(ocrText);
        await sendToBackend(cleaned);
        setLoading(false);
      };
      img.src = e.target.result;
    };

    reader.readAsDataURL(image);
  };

  const solveEditedText = async () => {
    const cleaned = cleanInstructionText(text);
    await sendToBackend(cleaned);
  };

  const sendToBackend = async (expression) => {
    setLoading(true);
    try {
      const res = await fetch("http://localhost:5000/solve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expression }),
      });
      const data = await res.json();
      if (data.solution) setSolution(data.solution);
      else setSolution("❌ " + data.error);
    } catch (err) {
      console.error("Server error:", err);
      setSolution("❌ Server error");
    }
    setLoading(false);
  };

  const downloadPDF = () => {
    const element = document.getElementById("pdf-output");
    html2pdf().from(element).save("solution.pdf");
  };

  return (
    <div className="container">
      <h1>📸 Multi-Language Math Solver</h1>

      <input type="file" accept="image/*" onChange={handleImageChange} />
      <button onClick={recognizeAndSolve} disabled={loading}>
        🧠 OCR & Solve
      </button>

      {loading && <p style={{ color: "#888" }}>⏳ Processing image & solving...</p>}

      {(text || solution) && (
        <div id="pdf-output" className="output">
          {text && (
            <>
              <h3>📝 OCR Text (Editable)</h3>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={5}
                placeholder={`Examples:
∫ sin(x) dx
d/dx (x^2 + 1)
solve(x**2 - 4, x)
Matrix([[2,3],[4,5]]).inv()
log(x)
(2+3)*(5-1)
`}
              />
              <button onClick={solveEditedText} disabled={loading}>
                ✅ Solve Edited Text
              </button>
            </>
          )}

          {solution && (
            <>
              <h3>✅ Solution:</h3>
              <div id="math-output" style={{ fontSize: "1.2rem", color: "#222" }}>
                {solution}
              </div>
            </>
          )}
        </div>
      )}

      {solution && (
        <button className="download-btn" onClick={downloadPDF}>
          📥 Download PDF
        </button>
      )}
    </div>
  );
};

export default App;