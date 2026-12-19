; Lume Merged NSIS hooks: auto-relaunch after silent in-app update & clean up on uninstall
!macro NSIS_HOOK_POSTINSTALL
  IfSilent 0 +2
    Exec '"$INSTDIR\lume-merged.exe"'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeMergedAdd"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeMergedAdd"
  DeleteRegKey HKCU "Software\Classes\lnkfile\shell\LumeMerged"
  DeleteRegKey HKCU "Software\Classes\InternetShortcut\shell\LumeMerged"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Lume Merged"
  DeleteRegKey HKCU "Software\lumemerged"
  nsExec::ExecToLog 'schtasks.exe /Delete /TN "LumeMergedAutoStart" /F'
!macroend
