const DB_NAME = "PrinceStudioDB";
const STORE_NAME = "projects";
const MAX_SIZE = 20 * 1024 * 1024;

let db;

function openStorage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = event => {
      const database = event.target.result;

      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };

    request.onsuccess = () => {
      db = request.result;
      resolve(db);
    };

    request.onerror = () => reject(request.error);
  });
}

function saveProject(file) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);

    store.add({
      name: file.name,
      type: file.type,
      size: file.size,
      file: file,
      createdAt: new Date().toISOString()
    });

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function getProjects() {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteProject(id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}

function downloadProject(project) {
  const url = URL.createObjectURL(project.file);
  const link = document.createElement("a");

  link.href = url;
  link.download = project.name;
  link.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatSize(bytes) {
  return bytes >= 1024 * 1024
    ? (bytes / 1024 / 1024).toFixed(2) + " MB"
    : (bytes / 1024).toFixed(1) + " KB";
}

async function renderProjects() {
  const projects = await getProjects();
  const list = document.getElementById("fileList");

  list.innerHTML = "";
  document.getElementById("storageStatus").textContent =
    projects.length + " saved projects";

  projects.forEach(project => {
    const card = document.createElement("article");
    card.className = "file-card";

    if (project.type.startsWith("image/")) {
      const image = document.createElement("img");
      image.src = URL.createObjectURL(project.file);
      image.alt = project.name;
      card.appendChild(image);
    } else {
      const icon = document.createElement("div");
      icon.textContent = "📄 PDF DOCUMENT";
      icon.style.padding = "30px 5px";
      card.appendChild(icon);
    }

    const name = document.createElement("p");
    name.className = "file-name";
    name.textContent = project.name;

    const meta = document.createElement("p");
    meta.className = "file-meta";
    meta.textContent = formatSize(project.size);

    const actions = document.createElement("div");
    actions.className = "actions";

    const download = document.createElement("button");
    download.textContent = "Download";
    download.addEventListener("click", () => downloadProject(project));

    const remove = document.createElement("button");
    remove.textContent = "Delete";
    remove.className = "delete";
    remove.addEventListener("click", async () => {
      if (confirm("Delete this saved project?")) {
        await deleteProject(project.id);
        renderProjects();
      }
    });

    actions.append(download, remove);
    card.append(name, meta, actions);
    list.appendChild(card);
  });
}

document.getElementById("fileInput").addEventListener("change", async event => {
  const files = [...event.target.files];

  for (const file of files) {
    if (file.size > MAX_SIZE) {
      alert(file.name + " exceeds the 20 MB limit.");
      continue;
    }

    if (
      !file.type.startsWith("image/") &&
      file.type !== "application/pdf"
    ) {
      alert("Unsupported file: " + file.name);
      continue;
    }

    try {
      await saveProject(file);
    } catch (error) {
      alert("Storage failed. Your browser may be out of storage space.");
      console.error(error);
    }
  }

  event.target.value = "";
  await renderProjects();
});

async function initializeStudio() {
  try {
    await openStorage();
    await renderProjects();
  } catch (error) {
    document.getElementById("storageStatus").textContent =
      "Storage unavailable in this browser.";
    console.error(error);
  }
}

initializeStudio();
