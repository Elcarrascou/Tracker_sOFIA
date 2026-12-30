import { describe, expect, it } from 'vitest';
import { entender, indexar, sugerirClaves, type TareaConocida } from '../src/lib/clasificador';
import { separarLineas } from '../src/lib/texto';
import type { Contraparte, Maestras, Persona, Proyecto } from '../src/lib/tipos';

const HOY = '2026-12-30';
const base = { orden: 0, activo: true };

const persona = (id: string, nombre: string, apodos: string[] = []): Persona => ({
  ...base, id, nombre, apodos, color: '#00818f', rol: 'miembro', usuario: null,
  user_id: null,
});
const proyecto = (id: string, nombre: string, palabras_clave: string[] = [], lider_id: string | null = null): Proyecto => ({
  ...base, id, nombre, palabras_clave, lider_id, descripcion: '', categoria_id: null, fecha_inicio: null, fecha_fin: null,
});
const contraparte = (id: string, nombre: string, palabras_clave: string[] = []): Contraparte => ({
  ...base, id, nombre, palabras_clave, ambito: 'interna',
});

// Mismos datos con los que parte la base.
const maestras: Maestras = {
  personas: [
    persona('karina', 'Karina', ['kari']),
    persona('marcela', 'Marcela', ['marce']),
    persona('alfredo', 'Alfredo', ['alfre']),
    persona('daniel', 'Daniel', ['dani']),
    persona('sofia', 'Sofía', ['sofi']),
  ],
  estados: [],
  prioridades: [
    { ...base, id: 'urgente', nombre: 'Urgente', color: '#b3261e', palabras_clave: ['urgente', 'lo antes posible'], es_inicial: false },
    { ...base, id: 'normal', nombre: 'Normal', color: '#525252', palabras_clave: [], es_inicial: true },
  ],
  tipos: [
    { ...base, id: 'tarea', nombre: 'Tarea', color: '#525252', palabras_clave: [], es_inicial: true },
    { ...base, id: 'contingencia', nombre: 'Contingencia', color: '#b45f06', palabras_clave: ['contingencia', 'caída'], es_inicial: false },
  ],
  categorias: [],
  contrapartes: [
    contraparte('gtm', 'Go to Market', ['go-to-market', 'gtm']),
    contraparte('ti', 'TI', ['sistemas']),
    contraparte('legal', 'Legal', ['contrato', 'acuerdo']),
    contraparte('facturacion', 'Facturación', ['conciliación', 'cobro']),
    contraparte('netflix', 'Netflix'),
    contraparte('hbo', 'HBO Max', ['hbo']),
  ],
  proyectos: [
    proyecto('p-hbo', 'Despliegue HBO', ['hbo', 'hbo max'], 'marcela'),
    proyecto('p-netflix', 'Activación Netflix en la plataforma', ['netflix']),
    proyecto('p-suc', 'Activación de OTTs en sucursal virtual', ['sucursal virtual', 'landing', 'landings', 'botón de activación'], 'daniel'),
  ],
};

const leer = (texto: string, tareas: TareaConocida[] = [], autor = 'sofia', m = maestras) =>
  entender(texto, indexar(m, tareas), { autor, hoy: HOY });

describe('los casos que contó Sofía', () => {
  it('conseguir la firma del acuerdo de HBO', () => {
    const r = leer('conseguir la firma del acuerdo de HBO');
    expect(r.proyecto).toEqual({ id: 'p-hbo', motivo: 'por «hbo»' });
    expect(r.titulo).toBe('Conseguir la firma del acuerdo de HBO');
    expect(r.responsable_id).toBeNull();
  });

  it('revisar la conciliación de Netflix', () => {
    expect(leer('revisar la conciliación de Netflix', [], 'marcela').proyecto?.id).toBe('p-netflix');
  });

  it('Daniel, por favor, revisa con TI…', () => {
    const r = leer('Daniel, por favor, revisa con TI que se puede activar este botón', [], 'karina');
    expect(r.responsable_id).toBe('daniel');
    expect(r.contraparte_id).toBe('ti');
    expect(r.titulo).toBe('Revisa con TI que se puede activar este botón');
  });

  it('una tarea sin pistas queda por clasificar', () => {
    expect(leer('verificar tal cosa del ambiente de prueba', [], 'karina').proyecto).toBeNull();
  });
});

describe('proyecto', () => {
  it('reconoce frases, plurales y palabras sin tilde', () => {
    expect(leer('mover boton de activacion').proyecto?.id).toBe('p-suc');
    expect(leer('actualizar los landings').proyecto?.id).toBe('p-suc');
  });

  it('no clasifica por una palabra genérica', () => {
    expect(leer('revisar activación con el cliente').proyecto).toBeNull();
    expect(leer('preparar despliegue').proyecto).toBeNull();
  });

  it('un proyecto nuevo sin palabras clave funciona con su nombre', () => {
    const m = { ...maestras, proyectos: [...maestras.proyectos, proyecto('p-disney', 'Lanzamiento Disney+')] };
    expect(leer('pedir logos a Disney', [], 'sofia', m).proyecto?.id).toBe('p-disney');
  });

  it('dos proyectos empatados quedan como alternativas', () => {
    const r = leer('comparar HBO y Netflix', [], 'alfredo');
    expect(r.proyecto).toBeNull();
    expect(r.alternativas).toEqual(expect.arrayContaining(['p-hbo', 'p-netflix']));
  });

  it('aprende de lo ya clasificado', () => {
    const tareas = ['Subir tráiler a la grilla', 'Validar tráiler', 'Pedir tráiler nuevo'].map((titulo) => ({
      titulo,
      proyecto_id: 'p-hbo',
    }));
    expect(leer('editar tráiler').proyecto).toBeNull();
    const r = leer('editar tráiler', tareas);
    expect(r.proyecto?.id).toBe('p-hbo');
    expect(r.proyecto?.motivo).toContain('se parece');
  });

  it('ignora proyectos archivados', () => {
    const m = { ...maestras, proyectos: maestras.proyectos.map((p) => ({ ...p, activo: p.id !== 'p-hbo' })) };
    expect(leer('firma de HBO', [], 'sofia', m).proyecto).toBeNull();
  });
});

describe('personas y contrapartes', () => {
  it('quien se menciona como contraparte no queda de responsable', () => {
    expect(leer('coordinar con Marcela el brief').responsable_id).toBeNull();
    expect(leer('avisar a Karina').responsable_id).toBeNull();
  });

  it('acepta apodos y menciones', () => {
    expect(leer('que marce revise el brief').responsable_id).toBe('marcela');
    const r = leer('revisar brief @alfre para el viernes');
    expect(r.responsable_id).toBe('alfredo');
    expect(r.titulo).toBe('Revisar brief');
    expect(r.fecha?.iso).toBe('2027-01-01');
    expect(leer('revisar brief para el viernes @sofi').titulo).toBe('Revisar brief');
  });

  it('distingue TI de ti', () => {
    expect(leer('esto es para ti').contraparte_id).toBeNull();
    expect(leer('revisar con ti el acceso').contraparte_id).toBe('ti');
  });

  it('prefiere la contraparte con la que hay que hablar', () => {
    expect(leer('ver con legal el contrato de Netflix').contraparte_id).toBe('legal');
  });
});

describe('título, prioridad y tipo', () => {
  it('quita la fecha solo si cierra la frase', () => {
    expect(leer('enviar minuta mañana').titulo).toBe('Enviar minuta');
    expect(leer('mañana enviar minuta').titulo).toBe('Mañana enviar minuta');
  });

  it('si la fecha se descarta, el título queda completo', () => {
    const r = entender('enviar minuta mañana', indexar(maestras, []), { autor: null, hoy: HOY, omitir: { fecha: true } });
    expect(r.fecha).toBeNull();
    expect(r.titulo).toBe('Enviar minuta mañana');
  });

  it('lee prioridad y tipo con palabras de los mantenedores', () => {
    const r = leer('URGENTE: caida de Netflix en decos');
    expect(r.prioridad_id).toBe('urgente');
    expect(r.tipo_id).toBe('contingencia');
  });

  it('guarda completo lo que no cabe en el título', () => {
    const largo = `Revisar ${'muchas cosas del contrato '.repeat(20)}`.trim();
    const r = leer(largo);
    expect(r.titulo.length).toBeLessThanOrEqual(241);
    expect(r.detalle).toBe(largo);
  });

  it('nunca deja un título vacío', () => {
    expect(leer('mañana').titulo).toBe('Mañana');
    expect(leer('@dani').titulo).toBe('@dani');
  });
});

describe('utilidades', () => {
  it('separa listas pegadas', () => {
    expect(separarLineas('- Uno\n• Dos\n3) Tres\n\n[ ] Cuatro\n15 enero revisar')).toEqual([
      'Uno', 'Dos', 'Tres', 'Cuatro', '15 enero revisar',
    ]);
  });

  it('sugiere palabras clave para proyectos nuevos', () => {
    expect(sugerirClaves('Lanzamiento Disney+ en la plataforma')).toEqual(['disney']);
  });
});
