import React from 'react';
import { createRoot } from 'react-dom/client';
import IllustratedDrivewayPlanner from './components/IllustratedDrivewayPlanner.jsx';
import './components/DrivewayPlanner.css';

class PlannerErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <main className="dp-recovery"><h1>The planner could not open</h1><p>Your saved draft stays in this browser. Reload the page to try again.</p><a href="/driveway-planner.html">Reload planner</a></main>;
    return this.props.children;
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode><PlannerErrorBoundary><IllustratedDrivewayPlanner /></PlannerErrorBoundary></React.StrictMode>,
);
