import { useParams } from 'react-router-dom';

export default function PeersConversion() {
  const { id } = useParams();
  return (
    <div className="p-default py-6">
      <h1>{id ? 'Peer' : 'Peers'}</h1>
      <p>This page is being converted to the NetBird dashboard design.</p>
    </div>
  );
}
