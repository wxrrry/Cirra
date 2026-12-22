#ifndef AppVersion
  #define AppVersion "1.2.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\release\Cirra"
#endif
#ifndef OutputDir
  #define OutputDir "..\artifacts"
#endif

[Setup]
AppId={{B4A8C7D1-9E2F-4C6B-8A1D-3E5F7A9C1B2D}
AppName=Cirra
AppVersion={#AppVersion}
AppPublisher=Cirra
AppPublisherURL=https://github.com/wxrrry/Cirra
DefaultDirName={autopf}\Cirra
DefaultGroupName=Cirra
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutputDir}
OutputBaseFilename=Cirra-Setup-x64
SetupIconFile=..\assets\icon.ico
UninstallDisplayIcon={app}\Cirra.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Cirra"; Filename: "{app}\Cirra.exe"
Name: "{autodesktop}\Cirra"; Filename: "{app}\Cirra.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Cirra.exe"; Description: "{cm:LaunchProgram,Cirra}"; Flags: nowait postinstall skipifsilent
