// Pixel-art "inbox" page. Replace CARDS with real data (or a backend) when you are ready.
const TAGS = ['all', '#work-stuff', '#vibecoding', '#content', '#misc'];
const CARDS = [
  { tag: '#vibecoding', q: 'how did you build the pond? any tutorials coming?', a: 'three.js for the fish and water, plus a lot of tinkering. a write-up is coming soon.' },
  { tag: '#content', q: 'what tools do you use for the visuals?', a: 'koi illustrations, a custom water shader and a lot of tinkering.', green: true },
  { tag: '#misc', q: 'favourite fish?', a: 'the koi, obviously.' },
];

export default function AskPage() {
  return (
    <section className="ask">
      <div className="sun" />
      <div className="cloud" style={{ left: '8%', top: '22%' }} />
      <div className="cloud" style={{ left: '64%', top: '46%' }} />
      <div className="cloud" style={{ left: '20%', top: '70%' }} />
      <div className="bar">
        <div><b>inbox</b><small>anon Q&amp;A, ask me anything</small></div>
        <a className="btn" href="#">back to pond</a>
      </div>
      <div className="tags">{TAGS.map((t) => <span className="tag" key={t}>{t}</span>)}</div>
      <div className="cards">
        {CARDS.map((c) => (
          <div className={'card' + (c.green ? ' g' : '')} key={c.q}>
            <small>anon · {c.tag}</small>
            <p>{c.q}</p>
            <p>{c.a}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
