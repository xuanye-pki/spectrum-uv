import { describe, expect, it } from 'vitest';
import {
  bitmaskToPositions,
  buildProcessTaskRequest,
  dtoToMethodRecord,
  dtoToProcessChain,
  dtoToProcessStep,
  methodRecordToDto,
  positionsToBitmask,
  processChainToDto,
  processStepToDto,
  type MethodDtoPassthrough,
} from '@/adapters';
import {
  EnumAbscissaUnit,
  EnumArithmeticOperator,
  EnumAutoSamplerType,
  EnumCellChangerType,
  EnumCurveTypes,
  EnumDataCollectionTimeUnit,
  EnumMethodStatus,
  EnumMethodType,
  EnumOrdinateUnit,
  EnumProcessingType,
  EnumSmoothType,
  EnumTableFlag,
} from '@/contracts';
import { validateMethodRecord, type InstrumentSubType, type MethodType } from '@/schemas/methodSchema';
import type { ProcessStep } from '@/schemas/processingSchema';
import { createMethodSeed } from '@/store/useWorkbenchStore';

describe('DTO <-> Domain Bidirectional Adapters', () => {
  it('round-trips all 6 method types with valid MethodRecord output', () => {
    const cases: Array<{ methodType: MethodType; instrumentSubType: InstrumentSubType }> = [
      { methodType: 'Scan', instrumentSubType: 'Lambda 365' },
      { methodType: 'ScanningQuant', instrumentSubType: 'Lambda 365+' },
      { methodType: 'WavelengthProgram', instrumentSubType: 'Lambda 365+' },
      { methodType: 'WavelengthQuant', instrumentSubType: 'Lambda 45' },
      { methodType: 'TimeDrive', instrumentSubType: 'Lambda 35 Peak' },
      { methodType: 'ThermalDenaturation', instrumentSubType: 'Lambda 365+' },
    ];

    for (const { methodType, instrumentSubType } of cases) {
      const original = createMethodSeed({
        id: 300 + cases.indexOf(cases.find((c) => c.methodType === methodType)!),
        name: `Test_${methodType}`,
        methodType,
        instrumentSubType,
        status: 'Draft',
      });

      const dto = methodRecordToDto(original);
      const restored = dtoToMethodRecord(dto, { existing: original });

      expect(restored.id).toBe(original.id);
      expect(restored.name).toBe(original.name);
      expect(restored.methodType).toBe(methodType);
      expect(restored.instrumentSubType).toBe(instrumentSubType);
      expect(restored.status).toBe(original.status);
      expect(restored.dataCollection.ordinateType).toBe(original.dataCollection.ordinateType);
      expect(restored.dataCollection.slitWidth).toBe(original.dataCollection.slitWidth);
      expect(restored.samples.length).toBe(original.samples.length);
      expect(validateMethodRecord(restored)).toEqual([]);
    }
  });

  it('maps TouchUI numeric enums faithfully (methodType, status, EnumCurveTypes Cubic=1/Quadratic=2)', () => {
    const method = createMethodSeed({
      id: 401,
      methodType: 'WavelengthQuant',
      status: 'Approved',
      slope: 1.75,
      intercept: -0.02,
      quant: {
        ...createMethodSeed().quant,
        curveType: 'Quadratic',
        calibrationType: 'SlopeIntercept',
        ordinateMode: 'PeakArea',
        baselineMode: 'OnePoint',
      },
    });

    const dto = methodRecordToDto(method);
    expect(dto.methodInfo.methodType).toBe(EnumMethodType.WavelengthQuant);
    expect(dto.methodInfo.status).toBe(EnumMethodStatus.Approved);
    expect(dto.methodSettings.quant?.calculationSetting?.curveType).toBe(EnumCurveTypes.Quadratic);
    expect(dto.methodSettings.quant?.calculationSetting?.slope).toBe(1.75);
    expect(dto.methodSettings.quant?.calculationSetting?.intercept).toBe(-0.02);

    const restored = dtoToMethodRecord(dto);
    expect(restored.methodType).toBe('WavelengthQuant');
    expect(restored.status).toBe('Approved');
    expect(restored.quant.curveType).toBe('Quadratic');
    expect(restored.quant.calibrationType).toBe('SlopeIntercept');
    expect(restored.quant.ordinateMode).toBe('PeakArea');
    expect(restored.quant.baselineMode).toBe('OnePoint');
    expect(restored.slope).toBe(1.75);
    expect(restored.intercept).toBe(-0.02);

    // Also verify Cubic = 1 does not collide with Quadratic = 2
    method.quant.curveType = 'Cubic';
    const cubicDto = methodRecordToDto(method);
    expect(cubicDto.methodSettings.quant?.calculationSetting?.curveType).toBe(EnumCurveTypes.Cubic);
    expect(dtoToMethodRecord(cubicDto).quant.curveType).toBe('Cubic');
  });

  it('routes PTCK Peltier vs Routine Peltier by instrument subtype and preserves wire quirks', () => {
    const ptckMethod = createMethodSeed({
      id: 402,
      methodType: 'ThermalDenaturation',
      instrumentSubType: 'Lambda 365+',
    });
    ptckMethod.accessories.peltier = true;
    ptckMethod.accessories.cellChanger = true;
    ptckMethod.accessories.cellCount = 6;
    ptckMethod.accessories.tempTarget = 85;
    ptckMethod.accessories.settings.cellChanger.positions = [1, 3, 5];
    ptckMethod.accessories.settings.peltier.probe2 = true;
    ptckMethod.accessories.settings.peltier.monitor = 'Probe 2';
    ptckMethod.accessories.settings.peltier.predicted = true;

    const ptckDto = methodRecordToDto(ptckMethod);
    expect(ptckDto.methodSettings.instrument?.ptckPeltier).toBeDefined();
    expect(ptckDto.methodSettings.instrument?.routinePeltier).toBeUndefined();
    expect(ptckDto.methodSettings.instrument?.ptckPeltier?.isDisplayProble2).toBe(true);
    expect(ptckDto.methodSettings.instrument?.cellChanger?.cellChangerType).toBe(
      EnumCellChangerType.Cell6_1
    );
    expect(ptckDto.methodSettings.instrument?.cellChanger?.activeCells).toBe(
      positionsToBitmask([1, 3, 5])
    );

    const restoredPtck = dtoToMethodRecord(ptckDto);
    expect(restoredPtck.accessories.peltier).toBe(true);
    expect(restoredPtck.accessories.tempTarget).toBe(85);
    expect(restoredPtck.accessories.settings.peltier.probe2).toBe(true);
    expect(restoredPtck.accessories.settings.peltier.monitor).toBe('Probe 2');
    expect(restoredPtck.accessories.settings.cellChanger.positions).toEqual([1, 3, 5]);
    expect(bitmaskToPositions(positionsToBitmask([2, 4, 8]), 8)).toEqual([2, 4, 8]);

    // Lambda 45 uses Routine Peltier + AutoSampler S25
    const routineMethod = createMethodSeed({
      id: 403,
      methodType: 'Scan',
      instrumentSubType: 'Lambda 45',
    });
    routineMethod.accessories.peltier = true;
    routineMethod.accessories.tempTarget = 37;
    routineMethod.accessories.settings.peltier.control = true;
    routineMethod.accessories.settings.peltier.external = true;
    routineMethod.accessories.autoSampler = true;
    routineMethod.accessories.settings.autoSampler.model = 'S25';
    routineMethod.accessories.settings.autoSampler.tray = 90;
    routineMethod.accessories.settings.autoSampler.depth = 125;

    const routineDto = methodRecordToDto(routineMethod);
    expect(routineDto.methodSettings.instrument?.routinePeltier).toMatchObject({
      isControl: true,
      isExternalProbe: true,
      temperature: 37,
    });
    expect(routineDto.methodSettings.instrument?.ptckPeltier).toBeUndefined();
    expect(routineDto.methodSettings.instrument?.autoSampler?.autoSampleType).toBe(
      EnumAutoSamplerType.S25
    );
    expect(routineDto.methodSettings.instrument?.autoSampler?.probeDepth).toBe(125);

    const restoredRoutine = dtoToMethodRecord(routineDto);
    expect(restoredRoutine.accessories.peltier).toBe(true);
    expect(restoredRoutine.accessories.tempTarget).toBe(37);
    expect(restoredRoutine.accessories.settings.peltier.external).toBe(true);
    expect(restoredRoutine.accessories.autoSampler).toBe(true);
    expect(restoredRoutine.accessories.settings.autoSampler.model).toBe('S25');
    expect(restoredRoutine.accessories.settings.autoSampler.tray).toBe(90);
    expect(restoredRoutine.accessories.settings.autoSampler.depth).toBe(125);
  });

  it('round-trips all 10 processing step types including TouchUI wire quirks', () => {
    const steps: ProcessStep[] = [
      {
        id: 's1',
        type: 'Smooth',
        name: 'Smooth',
        enabled: true,
        params: { smoothType: 'SavitzkyGolay', width: 13, overRange: true, start: 220, end: 360 },
      },
      {
        id: 's2',
        type: 'Derivative',
        name: 'Derivative',
        enabled: true,
        params: { order: 2, width: 9, method: 'SimpleDifference' },
      },
      {
        id: 's3',
        type: 'Normalize',
        name: 'Normalize',
        enabled: true,
        params: {
          value: 1.5,
          flag: 'AbscissaPoint',
          start: 200,
          end: 400,
          abscissaPoint: 260,
          zeroPoint: 'Manualzero',
          manualVal: 0.05,
        },
      },
      {
        id: 's4',
        type: 'Arithmetic',
        name: 'Arithmetic',
        enabled: true,
        params: {
          operator: '/',
          hasParameter: true,
          parameter: 2.5,
          referenceId: null,
          referenceName: '',
        },
      },
      {
        id: 's5',
        type: 'Difference',
        name: 'Difference',
        enabled: true,
        params: {
          referenceId: 'ref_blank_te',
          referenceName: 'TE Blank',
          autoFactor: false,
          factor: 0.8,
        },
      },
      {
        id: 's6',
        type: 'ConvertX',
        name: 'Convert X',
        enabled: true,
        params: { abscissa: 'cm-1', delta: 4 },
      },
      {
        id: 's7',
        type: 'ConvertY',
        name: 'Convert Y',
        enabled: true,
        params: { ordinate: '%T' },
      },
      {
        id: 's8',
        type: 'Interpolate',
        name: 'Interpolate',
        enabled: true,
        params: { start: 210, end: 390, delta: 0.5 },
      },
      {
        id: 's9',
        type: 'PeakTable',
        name: 'Peak Table',
        enabled: true,
        params: {
          ordinate: 'A',
          thresholdA: 0.12,
          thresholdT: 2,
          start: 200,
          end: 400,
          peaks: true,
          bases: true,
          displayType: 'TopX',
          topXPeaks: 3,
          actualDataPoint: true,
          abscissaDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 2 },
          ordinateDS: { mode: 'SignificantFigure', significantFigure: 5, decimalPlace: 4 },
        },
      },
      {
        id: 's10',
        type: 'Equation',
        name: 'Purity Ratio',
        enabled: true,
        params: {
          favoriteId: null,
          name: 'Purity Ratio',
          variableName: 'Purity_260_280',
          content: 'Yval([All], 260) / Yval([All], 280)',
          spectra: [{ spectrumId: 'ref_blank_te', name: 'TE Blank', source: 'SavedTask' }],
          columnKey: 'eq_s10',
          targetTable: 'SampleCustom',
          equationResult: {
            columnName: 'Purity_260_280',
            unit: 'ratio',
            color: '#167C80',
            decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 3 },
          },
          condition: {
            condition: 'Purity_260_280',
            operator: 'Between',
            value1: '1.8',
            value2: '2.0',
            trueAction: { actionType: 'AddText', extra: '(OK)', applyToRow: false, fillColor: 'positive' },
            falseAction: { actionType: 'ReplaceWithText', extra: 'FAIL', applyToRow: true, fillColor: 'negative' },
          },
        },
      },
    ];

    const dtos = processChainToDto(steps);
    expect(dtos).toHaveLength(10);
    expect(dtos[0].smooth?.smoothType).toBe(EnumSmoothType.SavitzkyGolay);
    expect(dtos[3].arithmetic?.operater).toBe(EnumArithmeticOperator.Divide);
    expect(dtos[5].convertX?.abscissa).toBe(EnumAbscissaUnit.SP16CmMinus1);
    expect(dtos[6].convertY?.ordinate).toBe(EnumOrdinateUnit.SP16PercentTransmittance);
    expect(dtos[9].equation?.processingType).toBe(EnumProcessingType.Equation);
    expect(dtos[9].equation?.tableFlag).toBe(EnumTableFlag.SampleCustom);
    expect(dtos[9].equation?.condition?.trueAction?.fillColor).toBe('#ffe7f5ee');

    const restored = dtoToProcessChain(dtos);
    expect(restored).toHaveLength(10);
    expect(restored.map((s) => s.type)).toEqual(steps.map((s) => s.type));

    // Check individual parameter fidelity
    expect(restored[0].params).toEqual(steps[0].params);
    expect(restored[1].params).toEqual(steps[1].params);
    expect(restored[2].params).toEqual(steps[2].params);
    expect(restored[3].params).toEqual(steps[3].params);
    expect(restored[4].params).toEqual(steps[4].params);
    expect(restored[5].params).toEqual(steps[5].params);
    expect(restored[6].params).toEqual(steps[6].params);
    expect(restored[7].params).toEqual(steps[7].params);
    expect(restored[8].params).toEqual(steps[8].params);
    if (restored[9].type === 'Equation' && steps[9].type === 'Equation') {
      expect(restored[9].params.variableName).toBe('Purity_260_280');
      expect(restored[9].params.targetTable).toBe('SampleCustom');
      expect(restored[9].params.spectra).toEqual(steps[9].params.spectra);
      expect(restored[9].params.condition).toEqual(steps[9].params.condition);
      expect(restored[9].params.equationResult).toEqual(steps[9].params.equationResult);
    }

    // Empty wrapper safely decodes to null
    expect(dtoToProcessStep({})).toBeNull();
  });

  it('filters disabled steps when building ProcessTaskReq and preserves passthrough metadata', () => {
    const method = createMethodSeed({ id: 404, methodType: 'ScanningQuant' });
    // Default ScanningQuant has 1 enabled Smooth + 1 disabled Derivative in preProcessChain
    expect(method.preProcessChain.some((s) => !s.enabled)).toBe(true);

    const draftDto = methodRecordToDto(method);
    expect(draftDto.methodSettings.preProcessChain).toHaveLength(2);

    const taskReq = buildProcessTaskRequest(method);
    expect(taskReq.preProcessChain).toHaveLength(1);
    expect(taskReq.preProcessChain[0].smooth).toBeDefined();

    // Passthrough preserves backend-only fields and correction expireUnit ('days')
    method.correction.expireTime = 2;
    method.correction.expireUnit = 'days';
    const passthrough: MethodDtoPassthrough = {
      methodInfo: { ownerId: 42, ownerName: 'LabAdmin', revision: 7, unlockCount: 2 },
      output: { emailSetting: { isSaveToEmail: true, emailTo: 'qa@lab.example' } },
      correctionInfo: { isReuseBaselines: true },
      numericFolderId: 99,
      correctionExpireUnit: 'days',
    };

    const withPt = methodRecordToDto(method, { passthrough });
    expect(withPt.methodInfo.ownerId).toBe(42);
    expect(withPt.methodInfo.revision).toBe(7);
    expect(withPt.folderId).toBe(99);
    expect(withPt.methodSettings.output?.emailSetting?.emailTo).toBe('qa@lab.example');
    expect(withPt.methodSettings.correctionInfo?.isReuseBaselines).toBe(true);
    expect(withPt.methodSettings.correctionInfo?.expirySetting).toEqual({
      isNeverExpire: false,
      expiryTime: 48,
      timeUnit: EnumDataCollectionTimeUnit.Hour,
    });

    const decoded = dtoToMethodRecord(withPt, { passthrough });
    expect(decoded.correction.expireTime).toBe(2);
    expect(decoded.correction.expireUnit).toBe('days');
  });

  it('round-trips protected custom sample columns and custom cell values', () => {
    const method = createMethodSeed({ id: 405, methodType: 'Scan' });
    method.tableFormat.columns.push({
      key: 'batch_lot',
      name: 'Batch Lot',
      kind: 'Data Entry',
      required: true,
      protected: true,
      isDataProtection: true,
    });
    method.samples[0].values = { ...(method.samples[0].values ?? {}), batch_lot: 'LOT-2026-09' };

    const dto = methodRecordToDto(method);
    const field = dto.methodSettings.fields?.find((f) => f.id === 'batch_lot');
    expect(field?.isDataProtection).toBe(true);
    expect(field?.isMandatory).toBe(true);

    const restored = dtoToMethodRecord(dto);
    const restoredCol = restored.tableFormat.columns.find((c) => c.key === 'batch_lot');
    expect(restoredCol?.isDataProtection).toBe(true);
    expect(restoredCol?.protected).toBe(true);
    expect(restored.samples[0].values?.batch_lot).toBe('LOT-2026-09');
  });
});
