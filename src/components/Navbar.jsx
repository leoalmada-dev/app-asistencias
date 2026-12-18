import { useState } from 'react';
import { Navbar, Container, Nav, Form } from 'react-bootstrap';
import { Link, NavLink } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { FaCog, FaMoon, FaSun, FaFutbol, FaChartBar } from 'react-icons/fa';
import { FaShirt, FaDumbbell } from 'react-icons/fa6';
import SelectorEquipo from './SelectorEquipo';

export default function CustomNavbar({ local, cuenta }) {
  const { modoOscuro, setModoOscuro } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const cerrar = () => setExpanded(false);

  return (
    <Navbar expand="lg" bg="body-tertiary" sticky="top" className="border-bottom"
      expanded={expanded} onToggle={setExpanded}>
      <Container>
        <Navbar.Brand as={Link} to="/" onClick={cerrar}>
          <img src="/002-negocio-1.png" alt="" width="30" height="30"
            className="d-inline-block align-middle me-2 mb-1" style={{ objectFit: 'contain' }} />
          miPlantel
        </Navbar.Brand>
        <Navbar.Toggle aria-controls="menu-principal" label="Menú principal" aria-expanded={expanded} />
        <Navbar.Collapse id="menu-principal">
          <Nav className="me-auto">
            {cuenta && <Nav.Link as={NavLink} to="/" end onClick={cerrar}>
              <FaShirt className="me-2" />Planteles
            </Nav.Link>}
            {(cuenta || local) && <Nav.Link as={NavLink} to="/entrenamientos" onClick={cerrar}>
              <FaDumbbell className="me-2" />Entrenamientos
            </Nav.Link>}
            {local && <Nav.Link as={NavLink} to="/partidos" onClick={cerrar}>
              <FaFutbol className="me-2" />Partidos
            </Nav.Link>}
            {(cuenta || local) && <Nav.Link as={NavLink} to="/estadisticas" onClick={cerrar}>
              <FaChartBar className="me-2" />Estadísticas
            </Nav.Link>}
          </Nav>
          <div className="d-flex flex-wrap gap-3 align-items-center py-2 py-lg-0">
            {local && <SelectorEquipo local equipos={local.equipos} equipoId={local.equipoId}
              seleccionar={id => { local.setEquipoId(id); cerrar(); }} />}
            <div className="d-flex gap-2 align-items-center">
              {modoOscuro ? <FaMoon /> : <FaSun />}
              <Form.Check type="switch" id="modoOscuroSwitch" aria-label="Modo oscuro"
                checked={modoOscuro} onChange={() => setModoOscuro(!modoOscuro)} />
            </div>
            {local && <Nav.Link as={NavLink} to="/configuracion" onClick={cerrar} title="Configuración">
              <FaCog className="fs-5" /><span className="ms-2 d-lg-none">Configuración</span>
            </Nav.Link>}
            {cuenta && <>
              <span className="small text-break">{cuenta.email}</span>
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => { cerrar(); cuenta.salir(); }}>Cerrar sesión</button>
            </>}
          </div>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
}
