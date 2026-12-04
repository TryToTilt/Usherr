// Usherr Bridge: the skin's styles and its font, loaded on demand by main.tsx
// only when the Bridge look is picked, so other looks don't pay for them.
import '@fontsource/antonio/latin-400.css'
import '@fontsource/antonio/latin-600.css'
import '@fontsource/antonio/latin-700.css'
import './bridge.css'
import { bridgePosters } from './look'

// how posters are framed (Your settings), before the first paint
document.documentElement.dataset.bridgePosters = bridgePosters()
