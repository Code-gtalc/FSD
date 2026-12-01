import { createRoot } from 'react-dom/client';
import ReactLab from './ReactLab.jsx';
import '../dist/output.css';
import '../styles.css';
import './react-lab.css';

createRoot(document.getElementById('react-demo-root')).render(<ReactLab />);
