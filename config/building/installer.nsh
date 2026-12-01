; AliançaShow: trava de versão do Windows no instalador.
;
; O app é Electron 37 (Chromium 138), que só roda no Windows 10 ou 11. O NSIS,
; porém, roda em qualquer Windows: num Windows 7/8/8.1 o instalador termina
; "com sucesso", cria os atalhos, e o programa simplesmente não abre (ou fecha
; sem mensagem). Aqui o instalador recusa antes de copiar qualquer arquivo e
; diz o motivo. O Windows de 32 bits já é barrado pelo próprio electron-builder
; (check64BitAndSetRegView), porque o pacote só traz x64.
;
; Este arquivo é salvo em UTF-8 com BOM: sem o BOM o NSIS lê os acentos na
; página de código do sistema e a mensagem sai embaralhada.

!macro customInit
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "O AliançaShow precisa do Windows 10 ou 11 (64 bits).$\r$\n$\r$\nEste computador tem uma versão anterior do Windows. Nela o programa até seria instalado, mas não abriria." /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
!macroend

; AliançaShow (leva B, configurações perdidas): o padrão do electron-builder MATA o
; app (Stop-Process e depois taskkill /F) e perde o que não foi salvo. Aqui nunca
; se fecha o programa por fora: pede para fechar pelo X (ele salva ao fechar) e
; procura de novo.
; - O próprio instalador/desinstalador não conta: o desinstalador "in place" roda
;   de $INSTDIR. O PID dele fica numa variável própria (aliancaPid), nunca num
;   registrador que o código do electron-builder usa depois.
; - Sem PowerShell (raro no Windows 10/11) vale o tasklist pelo nome do
;   electron-builder. Limite conhecido: o "ç" de AliançaShow.exe pode fazer o
;   tasklist não achar o programa aberto, e aí instala por cima.
; - Silencioso (/S) com o programa aberto: cancela (/SD IDCANCEL).
!macro customCheckAppRunning
  Var /GLOBAL aliancaPid
  !insertmacro IS_POWERSHELL_AVAILABLE
  System::Call 'kernel32::GetCurrentProcessId() i.s'
  Pop $aliancaPid
  ${if} ${isUpdated}
    Sleep 3000
  ${endIf}
  aliancaProcura:
  ${if} $IsPowerShellAvailable == 0
    nsExec::Exec `"$PowerShellPath" -C "if ((Get-CimInstance -ClassName Win32_Process | ? {$$_.Path -and $$_.ProcessId -ne $aliancaPid -and $$_.Path.StartsWith('$INSTDIR', 'CurrentCultureIgnoreCase')}).Count -gt 0) { exit 0 } else { exit 1 }"`
    Pop $R0
  ${else}
    !insertmacro FIND_PROCESS "${APP_EXECUTABLE_FILENAME}" $R0
  ${endIf}
  ${if} $R0 == 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "O AliançaShow está aberto.$\r$\n$\r$\nFeche o programa pelo X (ele salva ao fechar), espere a janela sumir e clique em Repetir.$\r$\n$\r$\nSe a mensagem continuar mesmo com o programa fechado, reinicie o computador e rode o instalador de novo." /SD IDCANCEL IDRETRY aliancaProcura
    SetErrorLevel 2
    Quit
  ${endIf}
!macroend
