// "Limpar para logo" (leva 31): o canal Main.ALIANCA_LOGO. A pasta e a de dados do perfil (config.dataPath ou Documentos/AliancaShow);
// toda a conta mora em aliancaLogoArquivoLogica.ts (so fs/path, testada com pasta temporaria).
import { getDataFolderRoot } from "../utils/files"
import { tratarLogo } from "./aliancaLogoArquivoLogica"

export const aliancaLogo = (data: any) => tratarLogo(data, getDataFolderRoot())
