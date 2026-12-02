import { useState, useEffect } from "react";
import { supabase, MODO_DEMO } from "./supabaseClient";
import LoginScreen from "./components/LoginScreen";
import MapaPotrero from "./components/MapaPotrero";

function App() {
  const [session, setSession] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoadingSession(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
  };

  if (loadingSession) return null;
  if (!session) return <LoginScreen />;
  return (
    <>
      {MODO_DEMO && (
        <div style={{
          padding: "3px 10px", background: "#b4441b", color: "#fff", textAlign: "center",
          fontSize: 12, fontWeight: 800,
        }}>
          MODO DEMO · datos sintéticos · no toca la base real
        </div>
      )}
      <MapaPotrero onLogout={handleLogout} />
    </>
  );
}

export default App;
