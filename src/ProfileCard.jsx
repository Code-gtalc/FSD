export default function ProfileCard({ name, role, skills }) {
  return (
    <article className="react-profile-card">
      <div className="react-profile-avatar" aria-hidden="true">
        {name.charAt(0)}
      </div>
      <p className="react-lab-eyebrow">PROFILE CARD</p>
      <h3>{name}</h3>
      <p className="react-profile-role">{role}</p>
      <h4>Skills</h4>
      <ul>
        {skills.map((skill) => (
          <li key={skill}>{skill}</li>
        ))}
      </ul>
    </article>
  );
}
