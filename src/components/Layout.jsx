import Navbar from './Navbar';
import { Container } from 'react-bootstrap';

export default function Layout({ children, local, cuenta }) {
  return (
    <>
      <Navbar local={local} cuenta={cuenta} />
      <Container as="main" className="py-4">
        <div className="mx-auto w-100" style={{ maxWidth: 960 }}>
          {children}
        </div>
      </Container>
    </>
  );
}
