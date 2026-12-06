import './styles/cabinet.css';
import { GameApp } from './ui/GameApp';

const root = document.getElementById('app');
if (root) {
  const app = new GameApp(root);
  void app.start();
}
