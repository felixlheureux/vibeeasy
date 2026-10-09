import "./styles.css";
import { createGame } from "./game/create-game";

// HMR teardown is asynchronous in Phaser 4. Wait before its replacement.
let disposed = false;
let game: ReturnType<typeof createGame> | undefined;
const ready = Promise.resolve(import.meta.hot?.data.destroyed).then(() => {
  if (!disposed) game = createGame();
});
if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose((data) => {
    disposed = true;
    data.destroyed = ready.then(() => game?.destroy());
  });
}
