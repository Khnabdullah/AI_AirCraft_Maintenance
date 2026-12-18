export default function PanelCard({ title, subtitle, children, accent = 'cyan', badge = null }) {
  return (
    <section className={`panel-card panel-${accent}`}>
      <header className="panel-head">
        <div className="panel-head-copy">
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {badge ? <div className="panel-head-badge">{badge}</div> : null}
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}
