import { defineConfig } from "vitest/config"
import base from "./vitest.config"

// `npm run test:layout` (revisao 27/nov, 06#28): em vez de uma lista de ~40 arquivos escrita a mao no package.json, roda TODO teste
// alianca*Guarda* e alianca*Logica* (guarda nova entra sozinha) mais os testes do leiaute que nao seguem esse nome.
// Arquivo novo fora do padrao que deva entrar na bateria do leiaute: acrescente em FORA_DO_PADRAO.
export const FORA_DO_PADRAO = [
    "src/frontend/utils/aliancaSirvoChatMotor.test.ts",
    "src/frontend/utils/aliancaMolduraEscritores.test.ts",
    "src/frontend/utils/aliancaTela.test.ts",
    "src/frontend/utils/aliancaGavetaToque.test.ts",
    "src/frontend/components/context/aliancaMenusBiblioteca.test.ts",
    "src/frontend/utils/aliancaConfigRascunho.test.ts",
    "src/frontend/utils/aliancaResumoSecao.test.ts",
    "src/frontend/utils/aliancaLogo.test.ts",
    "src/frontend/utils/aliancaShowNovoNoBloco.test.ts",
    "src/frontend/utils/aliancaEscolherBloco.test.ts"
]

// spread (e nao mergeConfig): mergeConfig SOMA os arrays, e o include da base (todos os testes) voltaria junto
export default defineConfig({
    ...base,
    test: {
        ...base.test,
        include: ["src/**/alianca*Guarda*.test.ts", "src/**/alianca*Logica*.test.ts", ...FORA_DO_PADRAO]
    }
})
