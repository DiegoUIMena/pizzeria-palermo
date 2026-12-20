const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT_DIR = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const CODE_DIRS = ["app", "components", "hooks", "lib"];
const MIN_SIZE_BYTES = 200 * 1024; // 200 KB
const VALID_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".svg"]);

function walk(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, results);
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

async function run() {
  const allPublicFiles = walk(PUBLIC_DIR);
  const targets = allPublicFiles.filter((file) => {
    const ext = path.extname(file).toLowerCase();
    if (!VALID_EXTS.has(ext)) return false;
    return fs.statSync(file).size >= MIN_SIZE_BYTES;
  });

  if (targets.length === 0) {
    console.log("No se encontraron imágenes PNG/JPG >= 200 KB en public/.");
    return;
  }

  console.log(`Encontradas ${targets.length} imágenes pesadas (>= 200 KB). Convirtiendo a WebP...\n`);

  const replacements = [];
  let totalBefore = 0;
  let totalAfter = 0;

  for (const filePath of targets) {
    const ext = path.extname(filePath);
    const webpPath = filePath.slice(0, -ext.length) + ".webp";
    const beforeSize = fs.statSync(filePath).size;

    const extLower = ext.toLowerCase();
    const sharpOpts =
      extLower === ".gif"
        ? { animated: true }
        : extLower === ".svg"
        ? { density: 150 }
        : undefined;

    const inputBuffer = fs.readFileSync(filePath);
    await sharp(inputBuffer, sharpOpts)
      .webp({ quality: 80, effort: 4 })
      .toFile(webpPath);

    const afterSize = fs.statSync(webpPath).size;
    totalBefore += beforeSize;
    totalAfter += afterSize;

    const oldUrl = "/" + path.relative(PUBLIC_DIR, filePath).replace(/\\/g, "/");
    const newUrl = "/" + path.relative(PUBLIC_DIR, webpPath).replace(/\\/g, "/");
    replacements.push({ oldUrl, newUrl, filePath });

    const savedPct = (((beforeSize - afterSize) / beforeSize) * 100).toFixed(1);
    console.log(
      `✅ ${oldUrl} (${(beforeSize / 1024).toFixed(1)} KB) -> ${newUrl} (${(afterSize / 1024).toFixed(1)} KB) [-${savedPct}%]`
    );

    // Eliminar archivo original pesado
    fs.unlinkSync(filePath);
  }

  // Actualizar referencias en el código fuente
  let updatedCodeFiles = 0;
  for (const dirName of CODE_DIRS) {
    const codeFiles = walk(path.join(ROOT_DIR, dirName)).filter((f) =>
      /\.(tsx?|jsx?|css|mjs|js)$/.test(f)
    );
    for (const codeFile of codeFiles) {
      let content = fs.readFileSync(codeFile, "utf8");
      let changed = false;
      for (const { oldUrl, newUrl } of replacements) {
        if (content.includes(oldUrl)) {
          content = content.split(oldUrl).join(newUrl);
          changed = true;
        }
      }
      if (changed) {
        fs.writeFileSync(codeFile, content, "utf8");
        updatedCodeFiles++;
        console.log(`📝 Referencias actualizadas en: ${path.relative(ROOT_DIR, codeFile)}`);
      }
    }
  }

  const savedMB = ((totalBefore - totalAfter) / (1024 * 1024)).toFixed(2);
  console.log(`\n🎉 Optimización completada:`);
  console.log(`   - Imágenes convertidas: ${targets.length}`);
  console.log(`   - Archivos de código actualizados: ${updatedCodeFiles}`);
  console.log(
    `   - Peso total: ${(totalBefore / (1024 * 1024)).toFixed(2)} MB -> ${(totalAfter / (1024 * 1024)).toFixed(2)} MB (ahorro de ${savedMB} MB)`
  );
}

run().catch((err) => {
  console.error("❌ Error optimizando imágenes:", err);
  process.exit(1);
});
