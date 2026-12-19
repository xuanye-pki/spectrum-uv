import {
  EnumValidationSpectrumType,
  type AutoSamplerModelId,
  type AutoSamplerModelSpec,
  type DecodedSpectrumPoint,
  type ISpectrumFileDecoder,
  type ITrayHardwareService,
  type ListTrayLayoutRes,
  type PbDtoTrayLayoutSetting,
  type SpectrumDecodeResult,
  type SpectrumFileFormat,
  type SpectrumFileValidationDto,
  type TrayLayoutDescriptor,
} from '@/contracts';
import type { InstrumentSubType } from '@/schemas/methodSchema';
import { positions } from '@/utils/accessories';

const S10_SUPPORTED_INSTRUMENTS: readonly InstrumentSubType[] = [
  'Lambda 365+',
  'Lambda 365',
  'Lambda 45',
];
const ALL_INSTRUMENTS: readonly InstrumentSubType[] = [
  'Lambda 365+',
  'Lambda 365',
  'Lambda 35 Peak',
  'Lambda 45',
];

function makePresetTray(model: AutoSamplerModelId, capacity: number, customLabel?: string): TrayLayoutDescriptor {
  const name = customLabel ?? `${model}x${capacity}`;
  return {
    model,
    name,
    displayName: `${model} ${capacity}-Position Tray`,
    capacity,
    multiRinse: 0,
    raw: {
      type: model,
      name,
      displayName: `${model} ${capacity}-Position Tray`,
      multiRinse: 0,
      stand: { x: 0, y: 0 },
      cells: positions(capacity).map((n) => ({ x: n, y: 0, name: String(n) })),
    },
  };
}

/**
 * Local tray hardware service encapsulating S10 (excluding Lambda 35 Peak), S23, S25,
 * per-model maxZ probe depth limits, and custom tray layout import.
 */
export class LocalTrayHardwareService implements ITrayHardwareService {
  private specs: AutoSamplerModelSpec[] = [
    {
      model: 'S10',
      supportedInstruments: S10_SUPPORTED_INSTRUMENTS,
      defaultTrayName: 'TrayE',
      maxX: 250,
      maxY: 180,
      maxZ: 120,
      fileExt: '.tray',
      trays: [
        makePresetTray('S10', 30, 'TrayE'),
        makePresetTray('S10', 60, 'TrayF'),
        makePresetTray('S10', 90, 'TrayG'),
      ],
    },
    {
      model: 'S23',
      supportedInstruments: ALL_INSTRUMENTS,
      defaultTrayName: 'S23x60',
      maxX: 300,
      maxY: 220,
      maxZ: 152,
      fileExt: '.tray',
      trays: [21, 60, 90, 96].map((c) => makePresetTray('S23', c)),
    },
    {
      model: 'S25',
      supportedInstruments: ALL_INSTRUMENTS,
      defaultTrayName: 'S25x60',
      maxX: 320,
      maxY: 240,
      maxZ: 152,
      fileExt: '.tray',
      trays: [21, 60, 90].map((c) => makePresetTray('S25', c)),
    },
  ];

  async queryTrayLayouts(instrumentSubType?: InstrumentSubType): Promise<AutoSamplerModelSpec[]> {
    const filtered = instrumentSubType
      ? this.specs.filter((s) => s.supportedInstruments.includes(instrumentSubType))
      : this.specs;
    return filtered.map((s) => ({ ...s, trays: s.trays.map((t) => ({ ...t })) }));
  }

  async getModelSpec(
    model: AutoSamplerModelId,
    instrumentSubType?: InstrumentSubType
  ): Promise<AutoSamplerModelSpec | null> {
    const all = await this.queryTrayLayouts(instrumentSubType);
    return all.find((s) => s.model === model) ?? null;
  }

  async getMaxProbeDepth(
    model: AutoSamplerModelId,
    instrumentSubType?: InstrumentSubType
  ): Promise<number> {
    const spec = await this.getModelSpec(model, instrumentSubType);
    return spec?.maxZ ?? 152;
  }

  async importCustomTray(
    model: AutoSamplerModelId,
    fileName: string,
    content: string
  ): Promise<{ ok: boolean; tray?: TrayLayoutDescriptor; error?: string }> {
    const spec = this.specs.find((s) => s.model === model);
    if (!spec) return { ok: false, error: `Unsupported autosampler model "${model}"` };

    try {
      const parsed = JSON.parse(content) as Partial<{
        name: string;
        displayName: string;
        capacity: number;
        cells: Array<{ x: number; y: number; name: string }>;
      }>;
      const capacity = parsed.cells?.length ?? parsed.capacity ?? 0;
      if (!Number.isInteger(capacity) || capacity <= 0 || capacity > 384) {
        return { ok: false, error: 'Custom tray must define 1 to 384 positions' };
      }
      const cleanName = (parsed.name || fileName.replace(/\.[^.]+$/, '')).trim();
      const tray: TrayLayoutDescriptor = {
        model,
        name: cleanName,
        displayName: parsed.displayName?.trim() || `${cleanName} (${capacity})`,
        capacity,
        multiRinse: 0,
        isCustom: true,
      };
      spec.trays = [...spec.trays.filter((t) => t.name !== tray.name), tray];
      return { ok: true, tray };
    } catch {
      return { ok: false, error: 'Invalid custom tray layout JSON' };
    }
  }

  async toWireResponse(): Promise<ListTrayLayoutRes> {
    const list: PbDtoTrayLayoutSetting[] = this.specs.map((spec) => ({
      type: spec.model,
      defaultTrayLayout: spec.defaultTrayName,
      maxX: spec.maxX,
      maxY: spec.maxY,
      maxZ: spec.maxZ,
      timeout: 30000,
      interval: 500,
      fileExt: spec.fileExt,
      list: spec.trays.map((t) =>
        t.raw ?? {
          type: spec.model,
          name: t.name,
          displayName: t.displayName,
          multiRinse: t.multiRinse,
          stand: { x: 0, y: 0 },
          cells: positions(t.capacity).map((n) => ({ x: n, y: 0, name: String(n) })),
        }
      ),
    }));
    return { list };
  }
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

/**
 * Built-in strict two-column delimited text spectrum decoder (CSV / TSV / TXT).
 */
export class DelimitedTextSpectrumDecoder implements ISpectrumFileDecoder {
  readonly id = 'delimited-text-decoder';
  readonly supportedExtensions: readonly SpectrumFileFormat[] = ['csv', 'tsv', 'txt'];

  canDecode(fileName: string): boolean {
    const ext = getExtension(fileName);
    return ext === 'csv' || ext === 'tsv' || ext === 'txt';
  }

  async validateFile(
    fileName: string,
    content: string | ArrayBuffer
  ): Promise<SpectrumFileValidationDto> {
    const result = await this.decode(fileName, content);
    return {
      hasCheckSum: false,
      spectrumType: result.ok
        ? EnumValidationSpectrumType.Scan
        : EnumValidationSpectrumType.Unknown,
    };
  }

  async decode(fileName: string, content: string | ArrayBuffer): Promise<SpectrumDecodeResult> {
    const text =
      typeof content === 'string'
        ? content
        : new TextDecoder('utf-8').decode(new Uint8Array(content));
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    const points: DecodedSpectrumPoint[] = [];
    for (let i = 0; i < lines.length; i++) {
      const cells = lines[i].split(/[\t,;]+/).map((s) => s.trim());
      if (cells.length < 2) {
        if (i === 0) continue;
        return { ok: false, error: `Line ${i + 1} must contain two numeric columns (X and Y)` };
      }
      const x = Number(cells[0]);
      const y = Number(cells[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        if (i === 0) continue; // Allow a single header row
        return { ok: false, error: `Line ${i + 1} contains non-numeric X/Y values` };
      }
      points.push({ x, y });
    }

    if (points.length < 2) {
      return { ok: false, error: 'Spectrum file must contain at least 2 valid X/Y data points' };
    }

    points.sort((a, b) => a.x - b.x);
    const ext = getExtension(fileName) as SpectrumFileFormat;
    const baseName = fileName.replace(/\.[^.]+$/, '').trim() || 'Imported_Spectrum';
    return {
      ok: true,
      payload: {
        name: baseName,
        format: this.supportedExtensions.includes(ext) ? ext : 'csv',
        abscissaUnit: 'nm',
        ordinateUnit: 'A',
        points,
        minX: points[0].x,
        maxX: points[points.length - 1].x,
      },
    };
  }
}

/**
 * Reserved `.sp` binary spectrum decoder contract stub.
 * Reports structured `requiresBackend: true` until the PerkinElmer `.sp` binary parser
 * or TouchUI `ComWrapperApi.uploadSpectrum` backend integration is connected.
 */
export class SpBinarySpectrumDecoderStub implements ISpectrumFileDecoder {
  readonly id = 'pe-sp-binary-stub';
  readonly supportedExtensions: readonly SpectrumFileFormat[] = ['sp'];

  canDecode(fileName: string, headerBytes?: Uint8Array): boolean {
    if (getExtension(fileName) === 'sp') return true;
    // PerkinElmer SP binary files begin with ASCII signature "PEPE".
    if (headerBytes && headerBytes.length >= 4) {
      return (
        headerBytes[0] === 0x50 &&
        headerBytes[1] === 0x45 &&
        headerBytes[2] === 0x50 &&
        headerBytes[3] === 0x45
      );
    }
    return false;
  }

  async validateFile(
    _fileName: string,
    content: string | ArrayBuffer
  ): Promise<SpectrumFileValidationDto> {
    const bytes =
      typeof content === 'string'
        ? new TextEncoder().encode(content)
        : new Uint8Array(content);
    const hasPeSignature =
      bytes.length >= 4 &&
      bytes[0] === 0x50 &&
      bytes[1] === 0x45 &&
      bytes[2] === 0x50 &&
      bytes[3] === 0x45;
    return {
      hasCheckSum: hasPeSignature,
      spectrumType: hasPeSignature
        ? EnumValidationSpectrumType.Scan
        : EnumValidationSpectrumType.Unknown,
    };
  }

  async decode(): Promise<SpectrumDecodeResult> {
    return {
      ok: false,
      requiresBackend: true,
      error:
        'Binary .sp spectrum decoding requires the TouchUI ComWrapper service or a registered .sp binary decoder.',
    };
  }
}

export class DefaultSpectrumDecoderRegistry {
  private decoders: ISpectrumFileDecoder[];

  constructor(initial?: ISpectrumFileDecoder[]) {
    this.decoders = initial ?? [
      new DelimitedTextSpectrumDecoder(),
      new SpBinarySpectrumDecoderStub(),
    ];
  }

  register(decoder: ISpectrumFileDecoder): void {
    this.decoders = [decoder, ...this.decoders.filter((d) => d.id !== decoder.id)];
  }

  getDecoder(fileName: string, headerBytes?: Uint8Array): ISpectrumFileDecoder | null {
    return this.decoders.find((d) => d.canDecode(fileName, headerBytes)) ?? null;
  }

  async decodeFile(
    fileName: string,
    content: string | ArrayBuffer
  ): Promise<SpectrumDecodeResult> {
    const header =
      typeof content === 'string'
        ? new TextEncoder().encode(content.slice(0, 16))
        : new Uint8Array(content.slice(0, 16));
    const decoder = this.getDecoder(fileName, header);
    if (!decoder) {
      return { ok: false, error: `Unsupported spectrum file format for "${fileName}"` };
    }
    return decoder.decode(fileName, content);
  }

  listSupportedExtensions(): string[] {
    const set = new Set<string>();
    for (const decoder of this.decoders) {
      for (const ext of decoder.supportedExtensions) {
        set.add(ext);
      }
    }
    return Array.from(set);
  }
}
