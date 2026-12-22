import React, { useCallback, useEffect, useState } from 'react';
import { WichtelAdminPanel } from '../components/WichtelAdminPanel';
import { WichtelRevealCard } from '../components/WichtelRevealCard';
import { useFamily } from '../FamilyContext';
import { familyService } from '../familyService';
import {
  WICHTEL_COLORS,
  type Profile,
  type WichtelAssignmentView,
  type WichtelColor,
  type WichtelExclusion,
  type WichtelParticipant,
  type WichtelRound,
} from '../types';
import {
  UiAlert,
  UiAvatar,
  UiBadge,
  UiButton,
  UiCard,
  UiConfirmModal,
} from '../ui';

type ActiveTab = 'none' | 'participants' | 'admin';
type ConfirmAction = 'draw' | 'reset' | null;

export interface WichtelnPageProps {
  onBackToPlanung?: () => void;
}

export const WichtelnPage: React.FC<WichtelnPageProps> = ({
  onBackToPlanung,
}) => {
  const { currentUser } = useFamily();

  const [round, setRound] = useState<WichtelRound | null>(null);
  const [participants, setParticipants] = useState<WichtelParticipant[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [assignment, setAssignment] = useState<WichtelAssignmentView | null>(
    null,
  );

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('none');
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null);

  const currentYear = new Date().getFullYear();
  const isAdmin = currentUser?.role === 'admin';

  const loadData = useCallback(async () => {
    try {
      const [{ round: activeRound, participants: parts }, profiles] =
        await Promise.all([
          familyService.getActiveWichtelRound(),
          familyService.getAllProfiles(),
        ]);

      setRound(activeRound);
      setParticipants(parts);
      setAllProfiles(profiles);

      if (activeRound && activeRound.status === 'drawn' && currentUser) {
        const myAssignment = await familyService.getMyWichtelAssignment(
          activeRound.id,
          currentUser.id,
        );
        setAssignment(myAssignment);
      } else {
        setAssignment(null);
      }
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Wichteldaten konnten nicht geladen werden.',
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [loadData]);

  const handleReveal = async () => {
    if (!assignment) return;
    setAdminError(null);
    try {
      await familyService.markWichtelRevealed(assignment.participantId);
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Los konnte nicht aufgedeckt werden.',
      );
    }
  };

  const handleCreateFirstRound = async () => {
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      const created = await familyService.createOrUpdateWichtelRound({
        title: `Weihnachten ${currentYear}`,
        year: currentYear,
        event_date: `${currentYear}-12-24`,
        status: 'open',
        colors: [...WICHTEL_COLORS],
        exclusions: [],
      });
      if (allProfiles.length > 0) {
        await familyService.setRoundParticipants(
          created.id,
          allProfiles.map((p) => p.id),
        );
      }
      setAdminSuccess(`Wichtelrunde „${created.title}“ wurde erstellt.`);
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Runde konnte nicht erstellt werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRoundDetails = async (patch: {
    title: string;
    year: number;
    event_date: string;
  }) => {
    if (!round) return;
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      await familyService.createOrUpdateWichtelRound({
        id: round.id,
        title: patch.title,
        year: patch.year,
        event_date: patch.event_date,
      });
      setAdminSuccess('Rundendaten wurden gespeichert.');
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Rundendaten konnten nicht gespeichert werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveParticipants = async (userIds: string[]) => {
    if (!round) return;
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      await familyService.setRoundParticipants(round.id, userIds);
      setAdminSuccess('Teilnehmerliste aktualisiert.');
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Teilnehmer konnten nicht aktualisiert werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveColors = async (colors: WichtelColor[]) => {
    if (!round) return;
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      await familyService.createOrUpdateWichtelRound({
        id: round.id,
        title: round.title,
        year: round.year,
        colors,
      });
      setAdminSuccess('Farb-Pool aktualisiert.');
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Farben konnten nicht gespeichert werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExclusions = async (exclusions: WichtelExclusion[]) => {
    if (!round) return;
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      await familyService.createOrUpdateWichtelRound({
        id: round.id,
        title: round.title,
        year: round.year,
        exclusions,
      });
      setAdminSuccess('Ausschlussregeln aktualisiert.');
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error
          ? err.message
          : 'Ausschlüsse konnten nicht gespeichert werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!round || !confirmAction) return;
    setBusy(true);
    setAdminError(null);
    setAdminSuccess(null);
    try {
      if (confirmAction === 'draw') {
        await familyService.drawWichtelRound(round.id);
        setAdminSuccess(
          'Die Auslosung war erfolgreich! Alle können jetzt ihr Los aufdecken.',
        );
      } else {
        await familyService.resetWichtelRound(round.id);
        setAdminSuccess('Die Wichtelrunde wurde zurückgesetzt.');
      }
      setConfirmAction(null);
      await loadData();
    } catch (err) {
      setAdminError(
        err instanceof Error ? err.message : 'Aktion fehlgeschlagen.',
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  const toggleTab = (tab: Exclude<ActiveTab, 'none'>) => {
    setActiveTab((prev) => (prev === tab ? 'none' : tab));
  };

  return (
    <div className="max-w-4xl mx-auto page-container">
      {onBackToPlanung && (
        <div>
          <UiButton
            variant="ghost"
            size="sm"
            extraClass="!px-2.5 !min-h-[36px] text-xs"
            onClick={onBackToPlanung}
          >
            ← Zurück zu Essen &amp; Einkauf
          </UiButton>
        </div>
      )}

      <div className="page-header">
        <h1 className="page-title">
          🎄 {round ? round.title : 'Wichteln'}
        </h1>
      </div>

      <UiAlert
        type="error"
        message={adminError}
        dismissible
        onDismiss={() => setAdminError(null)}
      />
      <UiAlert
        type="success"
        message={adminSuccess}
        dismissible
        onDismiss={() => setAdminSuccess(null)}
      />

      {loading ? (
        <UiCard className="py-12 flex flex-col items-center justify-center text-center gap-3">
          <span className="text-4xl animate-spin" aria-hidden="true">
            ❄️
          </span>
          <p className="text-sm font-medium text-muted">
            Wichteldaten werden geladen...
          </p>
        </UiCard>
      ) : !round ? (
        <UiCard className="py-10 text-center space-y-4">
          <div className="text-5xl leading-none">🎅</div>
          <h2 className="text-xl font-bold text-main">
            Noch keine aktive Wichtelrunde
          </h2>
          {isAdmin ? (
            <div>
              <UiButton
                variant="primary"
                loading={busy}
                onClick={handleCreateFirstRound}
              >
                ✨ Erste Wichtelrunde anlegen ({currentYear})
              </UiButton>
            </div>
          ) : (
            <p className="text-sm text-muted">
              Sobald ein Familien-Admin eine Wichtelrunde anlegt, erscheint sie
              hier.
            </p>
          )}
        </UiCard>
      ) : (
        <>
          <WichtelRevealCard
            round={round}
            participantCount={participants.length}
            assignment={assignment}
            onReveal={handleReveal}
          />

          {/* Progressive disclosure toggle bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <UiButton
              variant={activeTab === 'participants' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => toggleTab('participants')}
            >
              👥 Teilnehmer ({participants.length})
            </UiButton>

            {isAdmin && (
              <UiButton
                variant={activeTab === 'admin' ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => toggleTab('admin')}
              >
                ⚙️ Auslosung &amp; Admin
              </UiButton>
            )}
          </div>

          {activeTab === 'participants' && (
            <UiCard className="space-y-4">
              <h2 className="section-title">
                👥 Teilnehmer ({participants.length})
              </h2>

              {participants.length === 0 ? (
                <p className="text-sm text-muted">
                  Noch keine Teilnehmer in dieser Runde eingetragen.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {participants.map((p) => {
                    const name = p.profile?.username || 'Unbekannt';
                    return (
                      <div
                        key={p.id}
                        className="card-subtle flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UiAvatar
                            name={name}
                            color={p.profile?.avatar_color}
                            size="sm"
                          />
                          <span className="text-sm font-semibold text-main truncate">
                            {name}
                          </span>
                        </div>

                        {round.status === 'drawn' && (
                          <UiBadge
                            variant={p.revealed ? 'success' : 'neutral'}
                            extraClass="shrink-0"
                          >
                            {p.revealed ? '🎁 Los aufgedeckt' : '📦 Versiegelt'}
                          </UiBadge>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </UiCard>
          )}

          {activeTab === 'admin' && isAdmin && (
            <WichtelAdminPanel
              round={round}
              participants={participants}
              allProfiles={allProfiles}
              busy={busy}
              onDraw={() => setConfirmAction('draw')}
              onReset={() => setConfirmAction('reset')}
              onSaveRoundDetails={handleSaveRoundDetails}
              onSaveParticipants={handleSaveParticipants}
              onSaveColors={handleSaveColors}
              onSaveExclusions={handleSaveExclusions}
            />
          )}

          <UiConfirmModal
            open={confirmAction !== null}
            icon={confirmAction === 'reset' ? '🔄' : '🎲'}
            title={
              confirmAction === 'reset'
                ? 'Runde zurücksetzen?'
                : round.status === 'drawn'
                  ? 'Wichtelrunde neu auslosen?'
                  : 'Wichtelrunde jetzt auslosen?'
            }
            message={
              confirmAction === 'reset'
                ? 'Alle bisherigen Wichtel-Zuteilungen und aufgedeckten Lose dieser Runde werden gelöscht. Die Runde ist danach wieder offen.'
                : round.status === 'drawn'
                  ? 'Achtung: Alle bisherigen Lose werden überschrieben und müssen neu aufgedeckt werden!'
                  : `Für ${participants.length} Teilnehmer werden jetzt zufällige Wichtel-Partner und Geschenkfarben unter Berücksichtigung aller Ausschlussregeln zugelost.`
            }
            confirmLabel={
              confirmAction === 'reset'
                ? 'Ja, zurücksetzen'
                : round.status === 'drawn'
                  ? 'Ja, neu auslosen'
                  : 'Jetzt auslosen'
            }
            variant={confirmAction === 'reset' ? 'danger' : 'primary'}
            loading={busy}
            onConfirm={handleConfirmExecute}
            onCancel={() => setConfirmAction(null)}
          />
        </>
      )}
    </div>
  );
};
