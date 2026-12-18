import { ConnectionBanner, ErrorToast } from './components/Toast.js';
import { ZoomOverlay } from './components/ZoomOverlay.js';
import { Gallery } from './screens/Gallery.js';
import { Game } from './screens/Game.js';
import { Home } from './screens/Home.js';
import { Lobby } from './screens/Lobby.js';
import { Sounds } from './screens/Sounds.js';
import { Welcome } from './screens/Welcome.js';
import { useStore } from './store.js';

const showGallery = () => new URLSearchParams(window.location.search).has('cards');
const showSounds = () => new URLSearchParams(window.location.search).has('sounds');

function Screen() {
  const restoring = useStore((s) => s.restoring);
  const session = useStore((s) => s.session);
  const room = useStore((s) => s.room);
  const game = useStore((s) => s.game);

  if (showGallery()) return <Gallery />;
  if (showSounds()) return <Sounds />;
  if (restoring) {
    return (
      <main className="flex h-full items-center justify-center text-stone-400" role="status">
        Connecting…
      </main>
    );
  }
  if (!session) return <Welcome />;
  if (!room) return <Home />;
  if (room.status !== 'lobby' && game) return <Game />;
  return <Lobby />;
}

export function App() {
  return (
    <div className="flex h-full flex-col">
      <ConnectionBanner />
      <div className="flex-1">
        <Screen />
      </div>
      <ErrorToast />
      <ZoomOverlay />
    </div>
  );
}
