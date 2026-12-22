#ifndef AppVersion
  #define AppVersion "1.3.0"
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
WizardImageFile=wizard-side.bmp
WizardSmallImageFile=wizard-small.bmp
WizardImageStretch=yes
WizardStyle=modern
DisableDirPage=auto
DisableProgramGroupPage=yes
DisableReadyPage=yes
UsePreviousAppDir=yes
UsePreviousTasks=yes
CloseApplications=yes
CloseApplicationsFilter=*.exe
RestartApplications=no
Compression=lzma2/max
SolidCompression=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"

[CustomMessages]
english.UpdateWelcome=Cirra is already installed. Continue to update to version {#AppVersion}. Your profile, tabs, bookmarks, and passwords will be preserved.
russian.UpdateWelcome=Cirra уже установлена. Нажмите «Далее», чтобы обновиться до версии {#AppVersion}. Профиль, вкладки, закладки и пароли полностью сохранятся.
english.UpdateTitle=Update Cirra
russian.UpdateTitle=Обновление Cirra

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Cirra"; Filename: "{app}\Cirra.exe"
Name: "{autodesktop}\Cirra"; Filename: "{app}\Cirra.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Cirra.exe"; Description: "{cm:LaunchProgram,Cirra}"; Flags: nowait postinstall skipifsilent

[Code]
function IsExistingInstall(): Boolean;
var
  KeyPath: String;
begin
  KeyPath := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{B4A8C7D1-9E2F-4C6B-8A1D-3E5F7A9C1B2D}_is1';
  Result := RegKeyExists(HKCU, KeyPath) or RegKeyExists(HKLM, KeyPath);
end;

procedure InitializeWizard();
begin
  if IsExistingInstall() then
  begin
    WizardForm.Caption := ExpandConstant('{cm:UpdateTitle} {#AppVersion}');
    WizardForm.WelcomeLabel1.Caption := ExpandConstant('{cm:UpdateTitle} → {#AppVersion}');
    WizardForm.WelcomeLabel2.Caption := ExpandConstant('{cm:UpdateWelcome}');
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  Exec('taskkill.exe', '/F /IM Cirra.exe /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec('taskkill.exe', '/F /IM cirra-core.exe /T', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Result := '';
end;
