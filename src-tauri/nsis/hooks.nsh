; SuperNotas NSIS hooks: optional .txt integration and installer options page.

!include nsDialogs.nsh

Var AssociateTxtCheckbox
Var AssociateTxt
Var AssociateTxtExplicit

Function AssociateTxtPage
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Integración con Windows" "Elige si quieres asociar los archivos .txt con SuperNotas."

  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}

  ${NSD_CreateCheckbox} 0 0u 100% 12u "Asociar SuperNotas con archivos .txt"
  Pop $AssociateTxtCheckbox

  ${If} $AssociateTxt == "1"
    ${NSD_Check} $AssociateTxtCheckbox
  ${Else}
    ReadRegStr $0 HKCU "Software\SuperNotas\Integration" "AssociatedTxt"
    ${If} $0 == "1"
      ${NSD_Check} $AssociateTxtCheckbox
    ${EndIf}
  ${EndIf}

  ${NSD_CreateLabel} 0 20u 100% 64u "SuperNotas se añadirá a la lista «Abrir con» para archivos .txt sin cambiar la aplicación predeterminada.$\r$\n$\r$\nSi marcas la casilla, SuperNotas pasará a ser la aplicación predeterminada de los archivos .txt; podrás cambiarla cuando quieras en Aplicaciones predeterminadas de Windows. El Bloc de notas clásico no se modifica."
  Pop $0

  nsDialogs::Show
FunctionEnd

Function AssociateTxtPageLeave
  ${NSD_GetState} $AssociateTxtCheckbox $AssociateTxt
  StrCpy $AssociateTxtExplicit "1"
FunctionEnd

!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Registrando a ${PRODUCTNAME} en Abrir con..."
  WriteRegStr HKCU "Software\Classes\.txt\OpenWithProgids" "SuperNotas.txt" ""
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt" "" "Documento de texto de SuperNotas"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt" "FriendlyTypeName" "Documento de texto de SuperNotas"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\shell" "" "open"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\shell\open" "" "Abrir con ${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\Application" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Classes\SuperNotas.txt\Application" "ApplicationIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"

  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "ApplicationCompany" "${MANUFACTURER}"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".txt" ""
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""

  WriteRegStr HKCU "Software\SuperNotas\Capabilities" "ApplicationName" "${PRODUCTNAME}"
  WriteRegStr HKCU "Software\SuperNotas\Capabilities" "ApplicationDescription" "Bloc de notas con pestañas para Windows 10"
  WriteRegStr HKCU "Software\SuperNotas\Capabilities\FileAssociations" ".txt" "SuperNotas.txt"
  WriteRegStr HKCU "Software\RegisteredApplications" "${PRODUCTNAME}" "Software\SuperNotas\Capabilities"

  ${If} $AssociateTxt == "1"
    ReadRegStr $1 HKCU "Software\Classes\.txt" ""
    ${If} $1 != "SuperNotas.txt"
      WriteRegStr HKCU "Software\SuperNotas\Integration" "PreviousTxtClass" "$1"
      WriteRegStr HKCU "Software\Classes\.txt" "" "SuperNotas.txt"
    ${EndIf}
    WriteRegStr HKCU "Software\SuperNotas\Integration" "AssociatedTxt" "1"
  ${Else}
    ${If} $UpdateMode == "1"
    ${AndIf} $AssociateTxtExplicit != "1"
      ; Keep an existing association during unattended updates.
    ${Else}
      ReadRegStr $1 HKCU "Software\Classes\.txt" ""
      ${If} $1 == "SuperNotas.txt"
        ReadRegStr $2 HKCU "Software\SuperNotas\Integration" "PreviousTxtClass"
        ${If} $2 == ""
          DeleteRegValue HKCU "Software\Classes\.txt" ""
        ${Else}
          WriteRegStr HKCU "Software\Classes\.txt" "" "$2"
        ${EndIf}
      ${EndIf}
      DeleteRegValue HKCU "Software\SuperNotas\Integration" "AssociatedTxt"
      DeleteRegValue HKCU "Software\SuperNotas\Integration" "PreviousTxtClass"
    ${EndIf}
  ${EndIf}

  !insertmacro UPDATEFILEASSOC
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode != "1"
    ReadRegStr $0 HKCU "Software\Classes\.txt" ""
    ${If} $0 == "SuperNotas.txt"
      ReadRegStr $1 HKCU "Software\SuperNotas\Integration" "PreviousTxtClass"
      ${If} $1 == ""
        DeleteRegValue HKCU "Software\Classes\.txt" ""
      ${Else}
        WriteRegStr HKCU "Software\Classes\.txt" "" "$1"
      ${EndIf}
    ${EndIf}

    DeleteRegValue HKCU "Software\Classes\.txt\OpenWithProgids" "SuperNotas.txt"
    DeleteRegKey HKCU "Software\Classes\SuperNotas.txt"
    DeleteRegKey HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe"
    DeleteRegValue HKCU "Software\RegisteredApplications" "${PRODUCTNAME}"
    DeleteRegKey HKCU "Software\SuperNotas\Capabilities"
    DeleteRegKey HKCU "Software\SuperNotas\Integration"
    DeleteRegKey HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"
    !insertmacro UPDATEFILEASSOC
  ${EndIf}
!macroend
