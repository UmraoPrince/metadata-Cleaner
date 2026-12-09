let mode="image";
let originalImage=null;
let currentImage=null;
let currentFile=null;
let rotation=0;
let brightness=100;
let contrast=100;
let watermark="";
let pdfDocument=null;
let pdfPage=1;

const $=id=>document.getElementById(id);

if(window.pdfjsLib){
  pdfjsLib.GlobalWorkerOptions.workerSrc=
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

// Tabs
document.querySelectorAll(".tab").forEach(button=>{
  button.addEventListener("click",()=>{
    document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));
    button.classList.add("active");
    mode=button.dataset.mode;
    $("fileInput").accept=mode==="image"?"image/*":".pdf,application/pdf";
    $("fileInput").value="";
    resetWorkspace();
  });
});

// Upload
$("fileInput").addEventListener("change",e=>{
  const file=e.target.files[0];
  if(file) processFile(file);
});

const dropArea=$("dropArea");
dropArea.addEventListener("dragover",e=>{
  e.preventDefault();
  dropArea.style.borderColor="#aaaaff";
});
dropArea.addEventListener("dragleave",()=>{
  dropArea.style.borderColor="";
});
dropArea.addEventListener("drop",e=>{
  e.preventDefault();
  const file=e.dataTransfer.files[0];
  if(file) processFile(file);
});

function processFile(file){
  if(file.size>20*1024*1024){
    alert("Maximum file size is 20 MB.");
    return;
  }

  if(mode==="image" && !file.type.startsWith("image/")){
    alert("Please select a valid image.");
    return;
  }

  if(mode==="pdf" && file.type!=="application/pdf"){
    alert("Please select a PDF file.");
    return;
  }

  currentFile=file;
  $("fileInfo").textContent=
    file.name+" · "+(file.size/1024).toFixed(1)+" KB";

  $("uploadContent").classList.add("hidden");
  $("preview").style.display="block";
  $("status").textContent="File loaded successfully.";

  if(mode==="image"){
    const reader=new FileReader();
    reader.onload=e=>{
      const img=new Image();
      img.onload=()=>{
        originalImage=img;
        rotation=0;
        brightness=100;
        contrast=100;
        watermark="";
        $("brightness").value=100;
        $("contrast").value=100;
        renderImage();
      };
      img.src=e.target.result;
    };
    reader.readAsDataURL(file);
  }else{
    loadPDF(file);
  }
}

// Image rendering
function renderImage(){
  if(!originalImage)return;
  const canvas=$("pdfCanvas");
  const ctx=canvas.getContext("2d");
  const angle=rotation*Math.PI/180;
  const swap=Math.abs(rotation)%180===90;

  canvas.width=swap?originalImage.height:originalImage.width;
  canvas.height=swap?originalImage.width:originalImage.height;

  ctx.save();
  ctx.translate(canvas.width/2,canvas.height/2);
  ctx.rotate(angle);
  ctx.filter=`brightness(${brightness}%) contrast(${contrast}%)`;
  ctx.drawImage(originalImage,-originalImage.width/2,
    -originalImage.height/2);
  ctx.restore();

  if(watermark){
    ctx.font="bold 28px Arial";
    ctx.fillStyle="rgba(255,255,255,.7)";
    ctx.textAlign="right";
    ctx.fillText(watermark,canvas.width-20,canvas.height-25);
  }

  $("imagePreview").classList.add("hidden");
  canvas.classList.remove("hidden");
}

$("brightness").addEventListener("input",e=>{
  brightness=Number(e.target.value);
  renderImage();
});
$("contrast").addEventListener("input",e=>{
  contrast=Number(e.target.value);
  renderImage();
});

function rotateImage(){
  if(!originalImage)return alert("Upload an image first.");
  rotation=(rotation+90)%360;
  renderImage();
}
function resetImage(){
  if(!originalImage)return;
  rotation=0;brightness=100;contrast=100;watermark="";
  $("brightness").value=100;
  $("contrast").value=100;
  $("watermarkText").value="";
  renderImage();
}
function applyWatermark(){
  if(!originalImage)return alert("Upload an image first.");
  watermark=$("watermarkText").value.trim();
  if(!watermark)return alert("Enter your watermark text.");
  renderImage();
  $("status").textContent="Your watermark has been added.";
}

// PDF preview
async function loadPDF(file){
  if(!window.pdfjsLib){
    alert("PDF library could not load. Check your internet connection.");
    return;
  }
  try{
    const bytes=await file.arrayBuffer();
    pdfDocument=await pdfjsLib.getDocument({data:bytes}).promise;
    pdfPage=1;
    $("pdfControls").classList.remove("hidden");
    $("brightnessControl").classList.add("hidden");
    $("contrastControl").classList.add("hidden");
    $("watermarkControl").classList.add("hidden");
    $("pdfInfo").textContent=pdfDocument.numPages+" total pages";
    await renderPDFPage();
  }catch(error){
    alert("Unable to read this PDF.");
    console.error(error);
  }
}
async function renderPDFPage(){
  if(!pdfDocument)return;
  const page=await pdfDocument.getPage(pdfPage);
  const viewport=page.getViewport({scale:1.25});
  const canvas=$("pdfCanvas");
  canvas.classList.remove("hidden");
  $("imagePreview").classList.add("hidden");
  canvas.width=viewport.width;
  canvas.height=viewport.height;
  await page.render({
    canvasContext:canvas.getContext("2d"),
    viewport:viewport
  }).promise;
  $("pdfInfo").textContent=
    "Page "+pdfPage+" of "+pdfDocument.numPages;
}
function nextPage(){
  if(pdfDocument&&pdfPage<pdfDocument.numPages){
    pdfPage++;renderPDFPage();
  }
}
function previousPage(){
  if(pdfDocument&&pdfPage>1){
    pdfPage--;renderPDFPage();
  }
}

// Download
async function downloadFile(){
  if(!currentFile)return alert("Upload a file first.");

  if(mode==="image"){
    showProcessing("Prince is exporting your image...");
    setTimeout(()=>{
      const canvas=$("pdfCanvas");
      canvas.toBlob(blob=>{
        if(blob){
          saveBlob(blob,"prince-studio-image.png");
          hideProcessing();
        }
      },"image/png");
    },150);
  }else{
    // Original PDF download, without changing its contents.
    showProcessing("Prince is preparing your PDF...");
    setTimeout(()=>{
      saveBlob(currentFile,"prince-studio-document.pdf");
      hideProcessing();
    },500);
  }
}

function saveBlob(blob,name){
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function showProcessing(message){
  $("processing").style.display="flex";
  $("processMessage").textContent=message;
  $("progressBar").style.width="0%";
  let progress=0;
  const timer=setInterval(()=>{
    progress=Math.min(progress+10,90);
    $("progressBar").style.width=progress+"%";
    if(progress>=90)clearInterval(timer);
  },100);
}
function hideProcessing(){
  $("progressBar").style.width="100%";
  setTimeout(()=>{
    $("processing").style.display="none";
    $("status").textContent="Your file is ready.";
  },350);
}

function resetWorkspace(){
  currentFile=null;originalImage=null;pdfDocument=null;
  $("preview").style.display="none";
  $("uploadContent").classList.remove("hidden");
  $("fileInfo").textContent="No file selected";
  $("pdfControls").classList.toggle("hidden",mode!=="pdf");
  $("brightnessControl").classList.toggle("hidden",mode==="pdf");
  $("contrastControl").classList.toggle("hidden",mode==="pdf");
  $("watermarkControl").classList.toggle("hidden",mode==="pdf");
  $("status").textContent="Ready to edit your file.";
}
