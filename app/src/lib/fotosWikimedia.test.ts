// Pruebas de la lectura y limpieza de Wikidata y Commons (módulo puro de fotos-artistas). Sin red.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  consultaSparql,
  debeGuardar,
  leerImageinfo,
  leerSparql,
  licenciaAceptada,
  limpiarUrlFoto,
  textoPlano,
  urlImageinfo,
} from '../../../supabase/functions/fotos-artistas/wikimedia.ts';

const MBID_A = '65f4f0c5-ef9e-490c-aee3-909e7ae6b2ab';
const MBID_B = 'a74b1b7f-71a5-4011-9441-d0b5e4122711';

function binding(mbid: string, nombre: string) {
  return {
    mbid: { type: 'literal', value: mbid },
    item: { type: 'uri', value: 'http://www.wikidata.org/entity/Q15920' },
    img: {
      type: 'uri',
      value: `http://commons.wikimedia.org/wiki/Special:FilePath/${nombre}`,
    },
  };
}

function sparql(bindings: unknown[]) {
  return { head: { vars: ['mbid', 'img'] }, results: { bindings } };
}

function imageinfo(
  extmetadata: Record<string, { value: string }>,
  opciones: { normalized?: unknown[]; title?: string } = {},
) {
  return {
    batchcomplete: true,
    query: {
      ...(opciones.normalized ? { normalized: opciones.normalized } : {}),
      pages: [
        {
          pageid: 147274500,
          ns: 6,
          title: opciones.title ?? 'File:Metallica March 2024.jpg',
          imagerepository: 'local',
          imageinfo: [
            {
              thumburl:
                'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Metallica_March_2024.jpg/500px-Metallica_March_2024.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
              thumbwidth: 500,
              thumbheight: 333,
              url: 'https://upload.wikimedia.org/wikipedia/commons/8/81/Metallica_March_2024.jpg?utm_source=commons.wikimedia.org',
              descriptionurl: 'https://commons.wikimedia.org/wiki/File:Metallica_March_2024.jpg',
              extmetadata,
            },
          ],
        },
      ],
    },
  };
}

const META_CC0 = {
  Artist: {
    value:
      '<a rel="nofollow" class="external text" href="https://www.flickr.com/people/162991176@N03">Library of Congress Life</a>',
  },
  LicenseShortName: { value: 'CC0' },
  LicenseUrl: { value: 'http://creativecommons.org/publicdomain/zero/1.0/deed.en' },
  License: { value: 'cc0' },
};

describe('consultaSparql', () => {
  it('incluye la propiedad P434 y el mbid entre comillas', () => {
    const q = consultaSparql([MBID_B]);
    assert.ok(q.includes('wdt:P434'));
    assert.ok(q.includes(`"${MBID_B}"`));
  });
});

describe('leerSparql', () => {
  it('una entrada por mbid con el título menor, descodificado', () => {
    const r = leerSparql(
      sparql([
        binding(MBID_A, 'Metallica%20March%202024.jpg'),
        binding(MBID_A, 'Zeta.jpg'),
        binding(MBID_B, 'Otro%20artista.png'),
      ]),
    );
    assert.equal(r.size, 2);
    assert.equal(r.get(MBID_A), 'File:Metallica March 2024.jpg');
    assert.equal(r.get(MBID_B), 'File:Otro artista.png');
  });

  it('descarta bindings mal formados', () => {
    const r = leerSparql(
      sparql([
        null,
        { mbid: { value: MBID_A } },
        { mbid: { value: MBID_A }, img: { value: 'https://example.com/x.jpg' } },
      ]),
    );
    assert.equal(r.size, 0);
  });

  it('ignora un FilePath con % mal formado sin lanzar', () => {
    const r = leerSparql(sparql([binding(MBID_A, '%E0%A4%A.jpg')]));
    assert.equal(r.size, 0);
  });

  it('con algo que no es un objeto o sin results: Map vacío', () => {
    assert.equal(leerSparql('hola').size, 0);
    assert.equal(leerSparql(null).size, 0);
    assert.equal(leerSparql({ head: {} }).size, 0);
  });
});

describe('urlImageinfo', () => {
  it('une los títulos con | y codifica', () => {
    const u = urlImageinfo(['File:A b.jpg', 'File:C.jpg']);
    assert.ok(u.startsWith('https://commons.wikimedia.org/w/api.php?action=query&format=json'));
    assert.ok(u.includes('iiurlwidth=500'));
    assert.ok(u.includes('titles=File%3AA%20b.jpg|File%3AC.jpg'));
  });
});

describe('leerImageinfo', () => {
  it('lee el fixture de Metallica', () => {
    const r = leerImageinfo(imageinfo(META_CC0));
    const f = r.get('File:Metallica March 2024.jpg');
    assert.ok(f);
    assert.equal(
      f.url,
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/81/Metallica_March_2024.jpg/500px-Metallica_March_2024.jpg',
    );
    assert.equal(f.autor, 'Library of Congress Life');
    assert.equal(f.licencia, 'CC0');
    assert.equal(f.licenciaUrl, 'http://creativecommons.org/publicdomain/zero/1.0/deed.en');
    assert.equal(f.paginaUrl, 'https://commons.wikimedia.org/wiki/File:Metallica_March_2024.jpg');
  });

  it('página missing: null', () => {
    const r = leerImageinfo({
      query: {
        pages: [{ ns: 6, title: 'File:Esto no existe encore 123.jpg', missing: true, imagerepository: '' }],
      },
    });
    assert.equal(r.get('File:Esto no existe encore 123.jpg'), null);
  });

  it('CC BY-SA sin autor: null', () => {
    const r = leerImageinfo(
      imageinfo({
        Artist: { value: '  ' },
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        License: { value: 'cc-by-sa-4.0' },
      }),
    );
    assert.equal(r.get('File:Metallica March 2024.jpg'), null);
  });

  it('CC BY-SA con autor: se acepta', () => {
    const r = leerImageinfo(
      imageinfo({
        Artist: { value: 'Ana' },
        LicenseShortName: { value: 'CC BY-SA 4.0' },
        License: { value: 'cc-by-sa-4.0' },
      }),
    );
    assert.equal(r.get('File:Metallica March 2024.jpg')?.autor, 'Ana');
  });

  it('licencia no aceptada (cc-by-nc): null', () => {
    const r = leerImageinfo(
      imageinfo({
        Artist: { value: 'Ana' },
        LicenseShortName: { value: 'CC BY-NC 2.0' },
        License: { value: 'cc-by-nc-2.0' },
      }),
    );
    assert.equal(r.get('File:Metallica March 2024.jpg'), null);
  });

  it('título normalizado: se encuentra por el título pedido', () => {
    const r = leerImageinfo(
      imageinfo(META_CC0, {
        normalized: [
          { fromencoded: false, from: 'File:Metallica_March_2024.jpg', to: 'File:Metallica March 2024.jpg' },
        ],
      }),
    );
    assert.ok(r.get('File:Metallica_March_2024.jpg'));
    assert.ok(r.get('File:Metallica March 2024.jpg'));
  });

  it('sin thumburl usa url', () => {
    const j = imageinfo(META_CC0) as any;
    delete j.query.pages[0].imageinfo[0].thumburl;
    const f = leerImageinfo(j).get('File:Metallica March 2024.jpg');
    assert.equal(f?.url, 'https://upload.wikimedia.org/wikipedia/commons/8/81/Metallica_March_2024.jpg');
  });

  it('entrada inválida: Map vacío', () => {
    assert.equal(leerImageinfo(42).size, 0);
    assert.equal(leerImageinfo({}).size, 0);
  });
});

describe('textoPlano', () => {
  it('quita etiquetas y descodifica entidades', () => {
    const t = textoPlano('<script>alert(1)</script>Ana &amp; Luis', 120);
    assert.equal(t, 'alert(1)Ana & Luis');
    assert.ok(!t?.includes('<'));
  });

  it('descodifica entidades numéricas y colapsa espacios', () => {
    assert.equal(textoPlano('  a &#39;b&#x41;&quot;  \n c ', 120), 'a \'bA" c');
  });

  it('recorta a max y devuelve null si queda vacío', () => {
    assert.equal(textoPlano('x'.repeat(5000), 120)?.length, 120);
    assert.equal(textoPlano('<b> </b>', 120), null);
  });

  it('recorta por puntos de código sin partir un par subrogado', () => {
    const t = textoPlano('a'.repeat(119) + '😀' + 'b', 120) as string;
    assert.ok(t.endsWith('😀'));
    assert.equal(Array.from(t).length, 120);
    assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(t));
  });
});

describe('licenciaAceptada', () => {
  it('clasifica las licencias', () => {
    assert.equal(licenciaAceptada('cc0'), 'libre');
    assert.equal(licenciaAceptada('pd-old-70'), 'libre');
    assert.equal(licenciaAceptada('cc-by-4.0'), 'atribucion');
    assert.equal(licenciaAceptada('cc-by-sa-3.0-de'), 'atribucion');
    assert.equal(licenciaAceptada('cc-by-nc-sa-4.0'), null);
    assert.equal(licenciaAceptada('gfdl'), null);
    assert.equal(licenciaAceptada(''), null);
  });
});

describe('limpiarUrlFoto', () => {
  it('solo https y hosts de Wikimedia, sin query', () => {
    assert.equal(limpiarUrlFoto('https://example.com/a.jpg'), null);
    assert.equal(limpiarUrlFoto('http://upload.wikimedia.org/a.jpg'), null);
    assert.equal(limpiarUrlFoto('no es url'), null);
    assert.equal(limpiarUrlFoto('https://upload.wikimedia.org:8443/a.jpg'), null);
    assert.equal(
      limpiarUrlFoto('https://upload.wikimedia.org/a.jpg?x=1'),
      'https://upload.wikimedia.org/a.jpg',
    );
  });
});

describe('debeGuardar', () => {
  it('solo con 200', () => {
    assert.equal(debeGuardar(200), true);
    assert.equal(debeGuardar(429), false);
    assert.equal(debeGuardar(500), false);
  });
});
