import { Form, InputGroup } from 'react-bootstrap';
import { FaShirt } from 'react-icons/fa6';

export default function SelectorEquipo({ equipos, equipoId, seleccionar, disabled, local }) {
  return (
    <InputGroup size={local ? 'sm' : undefined} style={{ maxWidth: local ? 250 : 380 }}>
      <InputGroup.Text><FaShirt aria-hidden="true" /></InputGroup.Text>
      <Form.Select
        aria-label="Seleccionar plantel"
        value={equipoId ?? ''}
        disabled={disabled}
        onChange={event => seleccionar(local ? Number(event.target.value) : event.target.value)}
      >
        {equipos.map(equipo => (
          <option key={equipo.id} value={equipo.id}>
            {equipo.nombre}{!local && ' · Fútbol ' + equipo.modalidad}
          </option>
        ))}
      </Form.Select>
    </InputGroup>
  );
}
