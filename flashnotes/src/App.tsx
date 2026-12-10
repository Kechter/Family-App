import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { OutlinerEditor } from './components/OutlinerEditor';
import { StudyLauncher } from './components/StudyLauncher';
import { StudySession } from './components/StudySession';
import { ImportExportView } from './components/ImportExportView';
import { SettingsView } from './components/SettingsView';

const MainView: React.FC = () => {
  const { activeTab, activeStudyConfig } = useApp();

  return (
    <AppShell>
      {activeTab === 'notes' && <OutlinerEditor />}
      {activeTab === 'study' &&
        (activeStudyConfig ? <StudySession /> : <StudyLauncher />)}
      {activeTab === 'import' && <ImportExportView />}
      {activeTab === 'settings' && <SettingsView />}
    </AppShell>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainView />
    </AppProvider>
  );
}

export default App;
