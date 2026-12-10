import React from 'react';
import { FamilyProvider, useFamily } from '../family/FamilyContext';
import { LoginPage } from '../family/pages/LoginPage';
import { FlashNotesApp } from './FlashNotesApp';

const StandaloneGate: React.FC = () => {
  const { currentUser, loadingAuth, signOut } = useFamily();

  if (loadingAuth) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-slate-950 text-slate-300">
        <div className="text-center space-y-2">
          <div className="text-2xl animate-pulse">⚡</div>
          <div className="text-sm font-medium">FlashNotes wird geladen...</div>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        onSuccessNavigate={() => {
          // Staying on flashnotes.html automatically unlocks FlashNotes once authenticated
        }}
      />
    );
  }

  if (currentUser.role !== 'admin') {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-slate-950 px-4 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center space-y-4">
          <div className="text-3xl">🔒</div>
          <h1 className="text-lg font-bold">Nur für Administratoren</h1>
          <p className="text-sm text-slate-400">
            Angemeldet als <strong>{currentUser.username}</strong>. Der
            FlashNotes-Lernbereich ist nur für Admins freigeschaltet.
          </p>
          <div className="flex flex-col gap-2">
            <a
              href="./index.html"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              Zur Familien-App wechseln
            </a>
            <button
              type="button"
              onClick={() => signOut()}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Abmelden
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden">
      <FlashNotesApp
        standalone
        onBackToFamily={() => {
          window.location.href = './index.html#/wichteln';
        }}
      />
    </div>
  );
};

export const StandaloneFlashNotesApp: React.FC = () => {
  return (
    <FamilyProvider>
      <StandaloneGate />
    </FamilyProvider>
  );
};

export default StandaloneFlashNotesApp;
