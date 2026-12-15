import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { AppErrorBoundary, FeedbackProvider, useFeedback } from './components/ui/ToastAndConfirm.tsx';
import { LandingPage } from './components/public/LandingPage.tsx';
import { IntakeWizard } from './components/public/IntakeWizard.tsx';
import { RequestTrackerModal } from './components/public/RequestTrackerModal.tsx';
import { AgencyDashboardShell } from './components/agency/AgencyDashboardShell.tsx';
import { ClientPortal } from './components/client/ClientPortal.tsx';

type AppRoute = 'landing' | 'intake' | 'workspace' | 'client_portal';

function BrieforaRouter() {
  const {
    profile,
    privateContact,
    authReady,
    authBusy,
    authError,
    signIn,
    signOutUser,
    refreshProfile,
  } = useAuth();
  const { toast } = useFeedback();

  const [route, setRoute] = useState<AppRoute>('landing');
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackerCode, setTrackerCode] = useState('');
  const [hasAutoRedirected, setHasAutoRedirected] = useState(false);

  useEffect(() => {
    if (authError) {
      toast('Authentication notice', 'error', authError);
    }
  }, [authError, toast]);

  // Role-based automatic landing redirect once a user signs in
  useEffect(() => {
    if (!authReady) return;
    if (!profile) {
      setHasAutoRedirected(false);
      if (route === 'workspace' || route === 'client_portal') {
        setRoute('landing');
      }
      return;
    }
    if (!hasAutoRedirected && route === 'landing') {
      setHasAutoRedirected(true);
      setRoute(profile.role === 'client' ? 'client_portal' : 'workspace');
    }
  }, [authReady, profile, route, hasAutoRedirected]);

  const handleOpenWorkspace = () => {
    if (!profile) {
      void signIn();
      return;
    }
    setRoute(profile.role === 'client' ? 'client_portal' : 'workspace');
  };

  const handleOpenPortalAfterIntake = () => {
    if (!profile) {
      void signIn();
      return;
    }
    setRoute(profile.role === 'client' ? 'client_portal' : 'workspace');
  };

  const handleSignOut = async () => {
    await signOutUser();
    setRoute('landing');
    toast('Signed out securely', 'info');
  };

  const isAgencyStaff =
    profile?.role === 'agency_admin' ||
    profile?.role === 'project_manager' ||
    profile?.role === 'team_member';

  return (
    <>
      {route === 'landing' && (
        <LandingPage
          profile={profile}
          authBusy={authBusy}
          onStartProject={() => setRoute('intake')}
          onTrackRequest={() => {
            setTrackerCode('');
            setTrackerOpen(true);
          }}
          onSignIn={signIn}
          onOpenWorkspace={handleOpenWorkspace}
        />
      )}

      {route === 'intake' && (
        <IntakeWizard
          onBack={() => setRoute(profile ? (isAgencyStaff ? 'workspace' : 'client_portal') : 'landing')}
          onTrackCode={(code) => {
            setTrackerCode(code);
            setTrackerOpen(true);
          }}
          onOpenPortal={handleOpenPortalAfterIntake}
        />
      )}

      {route === 'workspace' && profile && isAgencyStaff && (
        <AgencyDashboardShell
          profile={profile}
          privateContact={privateContact}
          onSignOut={handleSignOut}
          onRefreshProfile={refreshProfile}
          onOpenLanding={() => setRoute('landing')}
          onStartNewBrief={() => setRoute('intake')}
          onPreviewClientPortal={() => setRoute('client_portal')}
        />
      )}

      {route === 'client_portal' && profile && (
        <ClientPortal
          profile={profile}
          privateContact={privateContact}
          onStartProject={() => setRoute('intake')}
          onSignOut={handleSignOut}
          onRefreshProfile={refreshProfile}
          onReturnToAgency={isAgencyStaff ? () => setRoute('workspace') : undefined}
        />
      )}

      <RequestTrackerModal
        open={trackerOpen}
        initialCode={trackerCode}
        onClose={() => setTrackerOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <FeedbackProvider>
        <AuthProvider>
          <BrieforaRouter />
        </AuthProvider>
      </FeedbackProvider>
    </AppErrorBoundary>
  );
}
