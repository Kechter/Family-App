import React from 'react';
import { useFamily } from '../FamilyContext';
import { UiAvatar, UiBadge, UiButton } from '../ui';

export type AppRoute = 'login' | 'wichteln' | 'calendar' | 'profile' | 'lernen' | 'gym';
export type FamilyRoute = Exclude<AppRoute, 'login'>;

export interface FamilyShellProps {
  route: FamilyRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

export const FamilyShell: React.FC<FamilyShellProps> = ({
  route,
  onNavigate,
  children,
}) => {
  const { currentUser, isDemoMode, signOut } = useFamily();
  const isAdmin = currentUser?.role === 'admin';
  const isFullScreenModule = route === 'lernen' || route === 'gym';

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    target: FamilyRoute,
  ) => {
    e.preventDefault();
    onNavigate(target);
  };

  const handleSignOut = async () => {
    await signOut();
    onNavigate('login');
  };

  return (
    <div
      className={
        isFullScreenModule
          ? 'h-[100dvh] overflow-hidden flex flex-col bg-canvas text-main'
          : 'min-h-[100dvh] flex flex-col bg-canvas text-main'
      }
    >
      {/* Slim Demo Mode Banner */}
      {isDemoMode && (
        <div
          className={`${
            isFullScreenModule ? 'hidden md:flex' : 'flex'
          } bg-brand-accent/15 border-b border-brand-accent/30 text-main text-xs py-1.5 px-4 text-center font-medium items-center justify-center gap-2`}
        >
          <span className="inline-block w-2 h-2 rounded-full bg-brand-accent animate-pulse" />
          <span>
            Demo-Modus (lokaler Browser-Speicher) – Supabase noch nicht verbunden
          </span>
        </div>
      )}

      {/* Top Header (hidden on mobile during /lernen and /gym for full 100dvh) */}
      <header
        className={
          isFullScreenModule
            ? 'app-header shadow-xs hidden md:block'
            : 'app-header shadow-xs'
        }
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Logo + Brand Name */}
          <a
            href="#/wichteln"
            onClick={(e) => handleLinkClick(e, 'wichteln')}
            className="flex items-center gap-2 sm:gap-3 group transition-transform active:scale-95 flex-shrink-0"
          >
            <img
              src="assets/icon.svg"
              alt="Familien-App Icon"
              className="w-8 h-8 sm:w-10 sm:h-10 drop-shadow-sm group-hover:scale-105 transition-transform"
            />
            <div className="flex flex-col">
              <span className="font-display font-bold text-base sm:text-lg text-main leading-tight tracking-tight group-hover:text-brand-primary transition-colors">
                Familien-App
              </span>
              <span className="hidden sm:block text-[11px] text-muted font-medium">
                Gemeinsam durch das Jahr
              </span>
            </div>
          </a>

          {/* Desktop Top Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1.5 bg-surface-alt/75 p-1 rounded-card border border-border/70">
            <a
              href="#/wichteln"
              onClick={(e) => handleLinkClick(e, 'wichteln')}
              className={`nav-pill ${
                route === 'wichteln' ? 'nav-pill-active' : ''
              }`.trim()}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 01-2-2V7a2 2 0 012-2h14a2 2 0 012 2v3a2 2 0 01-2 2m-14 0v7a2 2 0 002 2h10a2 2 0 002-2v-7"
                />
              </svg>
              Wichteln
            </a>

            <a
              href="#/calendar"
              onClick={(e) => handleLinkClick(e, 'calendar')}
              className={`nav-pill ${
                route === 'calendar' ? 'nav-pill-active' : ''
              }`.trim()}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              Kalender
            </a>

            <a
              href="#/profile"
              onClick={(e) => handleLinkClick(e, 'profile')}
              className={`nav-pill ${
                route === 'profile' ? 'nav-pill-active' : ''
              }`.trim()}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              Profil
            </a>

            {isAdmin && (
              <>
                <a
                  href="#/lernen"
                  onClick={(e) => handleLinkClick(e, 'lernen')}
                  className={`nav-pill ${
                    route === 'lernen' ? 'nav-pill-active' : ''
                  }`.trim()}
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222"
                    />
                  </svg>
                  Lernen
                </a>
                <a
                  href="#/gym"
                  onClick={(e) => handleLinkClick(e, 'gym')}
                  className={`nav-pill ${
                    route === 'gym' ? 'nav-pill-active' : ''
                  }`.trim()}
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"
                    />
                  </svg>
                  Gym
                </a>
              </>
            )}
          </nav>

          {/* Right Actions: User Pill & Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
            {currentUser && (
              <a
                href="#/profile"
                onClick={(e) => handleLinkClick(e, 'profile')}
                className="flex items-center gap-2 pl-1.5 pr-2.5 sm:pr-3 py-1 bg-surface-alt hover:bg-surface rounded-full border border-border transition-colors shadow-xs"
                title="Mein Profil öffnen"
              >
                <UiAvatar
                  name={currentUser.username}
                  color={currentUser.avatar_color}
                  size="sm"
                />
                <span className="text-sm font-semibold text-main max-w-[85px] sm:max-w-[130px] truncate">
                  {currentUser.username}
                </span>
                {isAdmin && (
                  <UiBadge
                    variant="primary"
                    extraClass="hidden sm:inline-flex text-[10px] py-0.5 px-1.5"
                  >
                    Admin
                  </UiBadge>
                )}
              </a>
            )}

            <UiButton
              variant="ghost"
              size="sm"
              onClick={() => void handleSignOut()}
              extraClass="min-w-[44px] min-h-[44px] p-2 text-muted hover:text-danger"
              title="Abmelden"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                />
              </svg>
              <span className="sr-only">Abmelden</span>
            </UiButton>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={
          isFullScreenModule
            ? 'fixed inset-0 z-30 md:static md:inset-auto md:z-auto w-full md:flex-1 min-h-0 md:h-[calc(100dvh-4rem)] overflow-hidden bg-canvas'
            : 'max-w-5xl mx-auto px-3 sm:px-4 pt-4 sm:pt-5 pb-28 md:pb-10 w-full flex-1'
        }
      >
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar (hidden on /lernen and /gym) */}
      {!isFullScreenModule && (
        <nav
          className={`mobile-nav px-1.5 py-1.5 grid items-center shadow-lg ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-3'
          }`}
        >
          <a
            href="#/wichteln"
            onClick={(e) => handleLinkClick(e, 'wichteln')}
            className={`mobile-tab ${
              route === 'wichteln' ? 'mobile-tab-active' : ''
            }`.trim()}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 01-2-2V7a2 2 0 012-2h14a2 2 0 012 2v3a2 2 0 01-2 2m-14 0v7a2 2 0 002 2h10a2 2 0 002-2v-7"
              />
            </svg>
            <span>Wichteln</span>
          </a>

          <a
            href="#/calendar"
            onClick={(e) => handleLinkClick(e, 'calendar')}
            className={`mobile-tab ${
              route === 'calendar' ? 'mobile-tab-active' : ''
            }`.trim()}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
            <span>Kalender</span>
          </a>

          <a
            href="#/profile"
            onClick={(e) => handleLinkClick(e, 'profile')}
            className={`mobile-tab ${
              route === 'profile' ? 'mobile-tab-active' : ''
            }`.trim()}
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
            <span>Profil</span>
          </a>

          {isAdmin && (
            <>
              <a
                href="#/lernen"
                onClick={(e) => handleLinkClick(e, 'lernen')}
                className="mobile-tab"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222"
                  />
                </svg>
                <span>Lernen</span>
              </a>
              <a
                href="#/gym"
                onClick={(e) => handleLinkClick(e, 'gym')}
                className="mobile-tab"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"
                  />
                </svg>
                <span>Gym</span>
              </a>
            </>
          )}
        </nav>
      )}
    </div>
  );
};
