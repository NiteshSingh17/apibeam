import { createRoot } from 'react-dom/client';
import { DeepSeek } from './components/deepseek';
import './style.css';

const div = document.createElement('div');
div.id = '__root_deepseek';
document.body.appendChild(div);

createRoot(div).render(<DeepSeek />);
