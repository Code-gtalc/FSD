import Header from './Header.jsx';
import ProfileCard from './ProfileCard.jsx';
import Counter from './Counter.jsx';

const skills = ['React', 'JavaScript', 'CSS'];

export default function ReactLab() {
  return (
    <div className="react-lab">
      <Header title="React components in action" />
      <p className="react-lab-intro">
        A small component tree built with props, JSX, and state.
      </p>
      <div className="react-lab-grid">
        <ProfileCard
          name="Alex Morgan"
          role="Frontend Developer"
          skills={skills}
        />
        <Counter />
      </div>
    </div>
  );
}
