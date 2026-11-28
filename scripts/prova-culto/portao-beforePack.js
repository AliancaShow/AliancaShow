// Gancho beforePack do electron-builder (config/building/electron-builder.yaml): o empacotamento so segue se o selo do portao do
// instalador (scripts/prova-culto/portao-instalador.mjs) for do HEAD atual e a arvore nao mudou depois dele. Lanca = o electron-builder para.
const { spawnSync } = require("child_process")
const { join } = require("path")

exports.default = async function portaoBeforePack() {
    const r = spawnSync(process.execPath, [join(__dirname, "portao-instalador.mjs"), "--conferir-selo"], { stdio: "inherit" })
    if (r.status !== 0) throw new Error("portao do instalador: selo ausente ou nao confere (veja acima). Gere com: npm run instalador")
}
