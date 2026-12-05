import type { Cancion, Concierto, Festival, Fecha, Proximo, Valoracion } from './tipos.ts';

// Datos inventados para iterar el diseño. Se sustituyen por los reales en fases posteriores.

export const HOY: Fecha = '2026-12-05';
export const LINEAS_SIN_EMPAREJAR = 2;
/** Usuaria de ejemplo (el perfil real llega con el acceso por código). */
export const USUARIA = { nombre: 'Ale' };

function canciones(titulos: string[], desdeEncore?: number, favorita?: string): Cancion[] {
  return titulos.map((titulo, i) => ({
    titulo,
    ...(desdeEncore !== undefined && i >= desdeEncore ? { enEncore: true } : {}),
    ...(titulo === favorita ? { favorita: true } : {}),
  }));
}

type Datos = {
  id: string;
  artista: string;
  fecha: Fecha;
  sala: string;
  ciudad: string;
  con?: string[];
  nota?: Valoracion;
  texto?: string;
  fav?: boolean;
  festivalId?: string;
  setlist?: Cancion[];
};

function c(d: Datos): Concierto {
  return {
    id: d.id,
    artista: d.artista,
    fecha: d.fecha,
    sala: d.sala,
    ciudad: d.ciudad,
    pais: 'España',
    setlist: d.setlist ?? [],
    acompanantes: d.con ?? [],
    valoracion: d.nota,
    nota: d.texto,
    favorito: d.fav ?? false,
    festivalId: d.festivalId,
    emparejado: 'si',
  };
}

export const FESTIVALES: Festival[] = [
  {
    id: 'f-madcool-2025',
    nombre: 'Mad Cool',
    edicion: 2025,
    inicio: '2025-07-09',
    fin: '2025-07-12',
    ciudad: 'Madrid',
    acompanantes: ['Laura', 'Dani'],
    valoracion: 4,
    nota: 'Calor, colas para el agua y un cierre de jueves enorme.',
  },
  {
    id: 'f-madcool-2026',
    nombre: 'Mad Cool',
    edicion: 2026,
    inicio: '2026-07-08',
    fin: '2026-07-11',
    ciudad: 'Madrid',
    acompanantes: ['Marta'],
    valoracion: 5,
  },
  {
    id: 'f-primavera-2023',
    nombre: 'Primavera Sound',
    edicion: 2023,
    inicio: '2023-06-01',
    fin: '2023-06-03',
    ciudad: 'Barcelona',
    acompanantes: ['Dani'],
    valoracion: 4,
  },
];

export const CONCIERTOS: Concierto[] = [
  c({ id: 'c01', artista: 'Arctic Monkeys', fecha: '2018-06-30', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Laura'], nota: 5, fav: true,
    setlist: canciones(['Brianstorm', 'Crying Lightning', 'Do I Wanna Know?', '505', 'R U Mine?'], 4, '505') }),
  c({ id: 'c02', artista: 'Jungle', fecha: '2018-11-17', sala: 'Sala But', ciudad: 'Madrid', con: ['Dani'], nota: 4 }),
  c({ id: 'c03', artista: 'Limp Bizkit', fecha: '2018-09-12', sala: 'La Riviera', ciudad: 'Madrid', con: ['Dani'], nota: 4, fav: true,
    texto: 'Mucho ruido y mucha nostalgia.',
    setlist: canciones(['Rollin\'', 'Break Stuff', 'My Generation', 'Nookie', 'Take a Look Around', 'Behind Blue Eyes', 'My Way'], 5, 'Break Stuff') }),
  c({ id: 'c04', artista: 'Dua Lipa', fecha: '2019-03-09', sala: 'WiZink Center', ciudad: 'Madrid', con: ['Laura', 'Marta'], nota: 4 }),
  c({ id: 'c05', artista: 'Vetusta Morla', fecha: '2019-10-26', sala: 'Palau Sant Jordi', ciudad: 'Barcelona', con: ['Dani'], nota: 5, fav: true }),
  c({ id: 'c06', artista: 'Rosalía', fecha: '2021-09-18', sala: 'Plaza de Toros de las Ventas', ciudad: 'Madrid', con: ['Marta'], nota: 5 }),
  c({ id: 'c07', artista: 'Love of Lesbian', fecha: '2021-12-03', sala: 'Sala Apolo', ciudad: 'Barcelona', con: ['Laura'], nota: 3 }),
  c({ id: 'c08', artista: 'Florence + The Machine', fecha: '2022-07-02', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Marta', 'Laura'], nota: 5 }),
  c({ id: 'c09', artista: 'Bad Bunny', fecha: '2022-05-14', sala: 'Estadio Metropolitano', ciudad: 'Madrid', nota: 4 }),
  c({ id: 'c10', artista: 'Phoebe Bridgers', fecha: '2023-05-27', sala: 'Sala Razzmatazz', ciudad: 'Barcelona', con: ['Marta'], nota: 5, fav: true }),
  c({ id: 'c11', artista: 'Rosalía', fecha: '2023-06-02', sala: 'Parc del Fòrum', ciudad: 'Barcelona', con: ['Dani'], nota: 4, festivalId: 'f-primavera-2023' }),
  c({ id: 'c12', artista: 'Caroline Polachek', fecha: '2023-06-01', sala: 'Parc del Fòrum', ciudad: 'Barcelona', con: ['Dani'], nota: 5, festivalId: 'f-primavera-2023' }),
  c({ id: 'c13', artista: 'Kendrick Lamar', fecha: '2023-06-03', sala: 'Parc del Fòrum', ciudad: 'Barcelona', con: ['Dani'], nota: 4, festivalId: 'f-primavera-2023' }),
  c({ id: 'c14', artista: 'Fontaines D.C.', fecha: '2024-02-10', sala: 'Sala Apolo', ciudad: 'Barcelona', con: ['Dani'], nota: 5 }),
  c({ id: 'c15', artista: 'Sabrina Carpenter', fecha: '2024-11-09', sala: 'Sant Jordi Club', ciudad: 'Barcelona', con: ['Laura'], nota: 4 }),
  c({ id: 'c16', artista: 'Izal', fecha: '2024-04-19', sala: 'Bizkaia Arena BEC', ciudad: 'Bilbao', con: ['Laura'] }),
  c({ id: 'c17', artista: 'The 1975', fecha: '2025-03-14', sala: 'WiZink Center', ciudad: 'Madrid', con: ['Marta', 'Laura'], nota: 5, fav: true,
    setlist: canciones(['Looking for Somebody', 'Chocolate', 'Robbers', 'Love Me', 'Sex', 'Give Yourself a Try'], 5, 'Robbers') }),
  c({ id: 'c18', artista: 'Fontaines D.C.', fecha: '2025-11-22', sala: 'Movistar Arena', ciudad: 'Madrid', con: ['Dani'], nota: 5, fav: true,
    setlist: canciones(['Starburster', 'Jackie Down the Line', 'Roman Holiday', 'I Love You', 'Favourite'], 4, 'I Love You') }),
  c({ id: 'c19', artista: 'Pulp', fecha: '2025-07-10', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Laura', 'Dani'], nota: 5, festivalId: 'f-madcool-2025' }),
  c({ id: 'c20', artista: 'Green Day', fecha: '2025-07-09', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Laura', 'Dani'], nota: 4, festivalId: 'f-madcool-2025' }),
  c({ id: 'c21', artista: 'Weezer', fecha: '2025-07-11', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Laura'], nota: 3, festivalId: 'f-madcool-2025' }),
  c({ id: 'c22', artista: 'Olivia Rodrigo', fecha: '2026-03-21', sala: 'Movistar Arena', ciudad: 'Madrid', con: ['Marta'], nota: 4 }),
  c({ id: 'c23', artista: 'Mitski', fecha: '2026-05-16', sala: 'Teatro Coliseum', ciudad: 'Madrid', con: ['Marta'] }),
  c({ id: 'c24', artista: 'Muse', fecha: '2026-07-09', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Marta'], nota: 5, festivalId: 'f-madcool-2026' }),
  c({ id: 'c25', artista: 'The Last Dinner Party', fecha: '2026-07-10', sala: 'Mad Cool Valdebebas', ciudad: 'Madrid', con: ['Marta'], nota: 5, festivalId: 'f-madcool-2026' }),
  c({ id: 'c26', artista: 'Orquesta Sinfónica y Coro Nacional en directo: Bandas Sonoras', fecha: '2026-10-18', sala: 'Auditorio Nacional', ciudad: 'Madrid', con: ['Laura'] }),
  c({ id: 'c27', artista: 'Sudden Death of Stars', fecha: '2026-11-07', sala: 'Kafe Antzokia', ciudad: 'Bilbao' }),
  c({ id: 'c28', artista: 'Hinds', fecha: '2026-11-28', sala: 'Sala Mon', ciudad: 'Valencia', nota: 4 }),
];

export const PROXIMOS: Proximo[] = [
  { id: 'p01', titulo: 'Harry Styles', fecha: '2027-07-31', ciudad: 'Madrid', sala: 'Metropolitano', acompanantes: ['Marta'] },
  { id: 'p02', titulo: 'Arde Bogotá', fecha: '2027-03-12', ciudad: 'Valencia', sala: 'Roig Arena', acompanantes: ['Laura', 'Dani'] },
];

export function buscarConcierto(id: string): Concierto | undefined {
  return CONCIERTOS.find((x) => x.id === id);
}

export function buscarFestival(id: string): Festival | undefined {
  return FESTIVALES.find((x) => x.id === id);
}
