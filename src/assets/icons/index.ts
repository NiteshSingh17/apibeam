import type { Provider } from '@src/pages/shared/providers';
import chatgpt from './chatgpt.svg';
import claude from './claude.svg';
import deepseek from './deepseek.svg';
import gemini from './gemini.svg';
import github from './github.svg';
import go from './go.svg';
import nodejs from './nodejs.svg';
import php from './php.svg';
import python from './python.svg';
import ruby from './ruby.svg';
import zai from './zai.svg';

export const providerIcons: Record<Provider, string> = { chatgpt, claude, gemini, zai, deepseek };
export const languageIcons = { nodejs, python, go, ruby, php };
export { github as githubIcon };
