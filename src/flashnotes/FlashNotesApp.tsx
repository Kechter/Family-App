import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { OutlinerEditor } from './components/OutlinerEditor';
import { StudyLauncher } from './components/StudyLauncher';
import { StudySession } from './components/StudySession';
import { ExamView } from './components/ExamView';
import { CodingDojoView } from './components/CodingDojoView';
import { ImportExportView } from './components/ImportExportView';
import { SettingsView } from './components/SettingsView';

interface FlashNotesInnerProps {
  onBackToFamily?: () => void;
  standalone?: boolean;
}

const FlashNotesInner: React.FC<FlashNotesInnerProps> = ({
  onBackToFamily,
  standalone = false,
}) => {
  const { activeTab, activeStudyConfig } = useApp();

  return (
    <AppShell onBackToFamily={onBackToFamily} standalone={standalone}>
      {activeTab === 'notes' && <OutlinerEditor />}
      {activeTab === 'study' &&
        (activeStudyConfig ? <StudySession /> : <StudyLauncher />)}
      {activeTab === 'coding' && <CodingDojoView />}
      {activeTab === 'exam' && <ExamView />}
      {activeTab === 'import' && <ImportExportView />}
      {activeTab === 'settings' && <SettingsView />}
    </AppShell>
  );
};

export interface FlashNotesAppProps {
  onBackToFamily?: () => void;
  standalone?: boolean;
}

export const FlashNotesApp: React.FC<FlashNotesAppProps> = ({
  onBackToFamily,
  standalone = false,
}) => {
  return (
    <AppProvider>
      <FlashNotesInner
        onBackToFamily={onBackToFamily}
        standalone={standalone}
      />
    </AppProvider>
  );
};

export default FlashNotesApp;
