# Varredura Haiku: CSS e tokens (resumo fiel)
1. !important na secao Luz de public/global.css: 14 regras.
   - .textfield/.togglefield/.checkboxfield borda entre campos: 1 (l.595, duplica .luz-pele para especificidade)
   - botoes MaterialButton (.outlined/.contained/.isActive): 4 (l.610,614,619,623)
   - grupo de botoes alternaveis (div:has(> button > .highlight)): 5 (l.778-788)
   - .tip svg: 1 (l.804)
   - .picker do MaterialColorInput: 2 (l.985,987) [remendo da 1.9.10]
   - .color-display[style*="background:transparent"]: 1 (l.992)
2. Valores soltos (sem var(--luz-*)): 106 cores em 29 arquivos Alianca*/janelas (+3 no global.css); 266 font-size px em 52 arquivos (+15 no global.css).
   Maiores: AliancaVisual (13 cores), AliancaMarcacoes (12), AliancaChamadas (12 cores, 18 font-size), AliancaRoteiro (9), AliancaModelosLista (6/12), AliancaChat (12 fs), AliancaItemEditando (12 fs), AliancaSpotlight (10 fs), AliancaMapaTelas (10 fs). Constantes COR_AUDIO/COR_VIDEO em AliancaTransporte*.
3. Seletores frageis na secao Luz: 15 (14 :has(, 1 [style*=). Ex.: div:has(> .textfield), div:has(> button > .highlight), .textfield:has(> .color-display) > label, .color-display[style*="background:transparent"].
4. Uso direto de componentes Material*: 104 arquivos / 432 tags (ColorInput 15 arq/18; Dropdown 44/94; FontDropdown 2/2; TextInput 45/84; NumberInput 46/127; ToggleSwitch 35/87; Checkbox 11/20). Campos proprios AliancaCampo*: so AliancaCampoNumero, usado so em EditValues.svelte.
