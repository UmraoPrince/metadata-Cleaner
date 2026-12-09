window.PrinceDesignModules = window.PrinceDesignModules || {};

window.PrinceDesignModules.exportDesign = async function exportDesign(canvas, format = "png") {
  const output = await html2canvas(canvas, {
    scale: 2,
    useCORS: true,
    backgroundColor: null
  });

  if (format === "pdf") {
    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF({
      orientation: "landscape",
      unit: "px",
      format: [900, 600]
    });

    const image = output.toDataURL("image/png");

    pdf.addImage(image, "PNG", 0, 0, 900, 600);

    pdf.save("prince-studio-design.pdf");

    return;
  }

  const mime = format === "jpg"
    ? "image/jpeg"
    : "image/png";

  const url = output.toDataURL(mime, 0.92);

  const link = document.createElement("a");

  link.href = url;
  link.download = `prince-studio-design.${format}`;

  link.click();
};
