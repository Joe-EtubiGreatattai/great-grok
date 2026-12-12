import Boot from './components/Boot.jsx';
import Gate from './components/Gate.jsx';
import Inspector from './components/Inspector.jsx';
import Stats from './components/Stats.jsx';
import Toast from './components/Toast.jsx';
import TopBar from './components/TopBar.jsx';
import TunnelList from './components/TunnelList.jsx';
import { useDashboard } from './hooks/useDashboard.js';
import { useToast } from './hooks/useToast.js';

export default function App() {
  const {
    screen,
    gateError,
    dismissGateError,
    hasToken,
    account,
    config,
    tunnels,
    requests,
    conn,
    signIn,
    signUp,
    lock,
    clearLog,
  } = useDashboard();

  const toast = useToast();

  if (screen === 'boot') return <Boot />;

  if (screen === 'gate') {
    return (
      <Gate
        error={gateError}
        onSignIn={signIn}
        onSignUp={signUp}
        onDismissError={dismissGateError}
      />
    );
  }

  return (
    <div className="app">
      <TopBar
        baseDomain={config.baseDomain}
        email={account.email}
        conn={conn}
        canLock={hasToken}
        onLock={lock}
      />
      <Stats tunnels={tunnels} requests={requests} />

      <main className="layout">
        <TunnelList tunnels={tunnels} config={config} token={account.tunnelToken} onCopied={toast.show} />
        <Inspector
          requests={requests}
          tunnels={tunnels}
          config={config}
          onClear={clearLog}
          onCopied={toast.show}
        />
      </main>

      <Toast message={toast.message} />
    </div>
  );
}
