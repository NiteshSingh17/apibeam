import { createRoot } from 'react-dom/client';
import { Gemini } from './components/gemini';
import './style.css';

const div = document.createElement('div');
div.id = '__root_gemini';
document.body.appendChild(div);

createRoot(div).render(<Gemini />);
