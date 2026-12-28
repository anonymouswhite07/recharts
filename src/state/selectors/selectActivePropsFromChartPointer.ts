import { createSelector } from 'reselect';
import { RechartsRootState } from '../store';
import { ActiveTooltipProps } from '../tooltipSlice';
import { selectChartLayout } from '../../context/chartLayoutContext';
import {
  selectTooltipAxisRangeWithReverse,
  selectTooltipAxisTicks,
  selectTooltipDisplayedData,
} from './tooltipSelectors';
import { selectChartOffsetInternal } from './selectChartOffsetInternal';
import { combineActiveProps, selectOrderedTooltipTicks } from './selectors';
import { selectPolarViewBox } from './polarAxisSelectors';
import { LayoutType, RelativePointer, TickItem } from '../../util/types';
import { selectTooltipAxisType } from './selectTooltipAxisType';
import { selectAxisScale, selectBaseAxis, selectUnfilteredCartesianItems } from './axisSelectors';
import { selectChartDataState } from './dataSelectors';
import { getValueByDataKey } from '../../util/ChartUtils';
import { isNullish } from '../../util/DataUtils';
import { isWellBehavedNumber } from '../../util/isWellBehavedNumber';
import { getActiveCartesianCoordinate } from '../../util/getActiveCoordinate';
import { CartesianGraphicalItemSettings } from '../graphicalItemsSlice';

const COORDINATE_TIE_EPSILON = 1e-6;

const pickChartPointer = (_state: RechartsRootState, chartPointer: RelativePointer) => chartPointer;

const selectCoreActivePropsFromChartPointer: (
  state: RechartsRootState,
  chartPointer: RelativePointer,
) => ActiveTooltipProps | undefined = createSelector(
  [
    pickChartPointer,
    selectChartLayout,
    selectPolarViewBox,
    selectTooltipAxisType,
    selectTooltipAxisRangeWithReverse,
    selectTooltipAxisTicks,
    selectOrderedTooltipTicks,
    selectChartOffsetInternal,
  ],
  combineActiveProps,
);

const resolvedTiedActivePropsCache = new WeakMap<
  ActiveTooltipProps,
  { state: RechartsRootState; result: ActiveTooltipProps }
>();

function itemOwnsEntry(
  item: CartesianGraphicalItemSettings,
  entry: unknown,
  chartData: ReadonlyArray<unknown> | undefined,
): boolean {
  if (item.data != null && item.data.length > 0) {
    return item.data.includes(entry);
  }
  return chartData != null && chartData.includes(entry);
}

function getDistanceToScaledValue(
  rawValue: unknown,
  pointerCrossCoordinate: number,
  mapValue: (val: unknown) => number | undefined,
): number | undefined {
  if (isNullish(rawValue)) {
    return undefined;
  }
  if (Array.isArray(rawValue)) {
    if (rawValue.length < 2 || isNullish(rawValue[0]) || isNullish(rawValue[1])) {
      return undefined;
    }
    const first = mapValue(rawValue[0]);
    const second = mapValue(rawValue[1]);
    if (!isWellBehavedNumber(first) || !isWellBehavedNumber(second)) {
      return undefined;
    }
    const min = Math.min(first, second);
    const max = Math.max(first, second);
    if (pointerCrossCoordinate < min) {
      return min - pointerCrossCoordinate;
    }
    if (pointerCrossCoordinate > max) {
      return pointerCrossCoordinate - max;
    }
    return 0;
  }
  const coordinate = mapValue(rawValue);
  if (!isWellBehavedNumber(coordinate)) {
    return undefined;
  }
  return Math.abs(coordinate - pointerCrossCoordinate);
}

/**
 * When multiple data points share the same coordinate along the tooltip axis
 * (e.g. a vertical line segment on a numeric XAxis), break the tie using the
 * pointer position along the cross axis.
 */
function resolveTiedCartesianActiveProps(
  state: RechartsRootState,
  chartPointer: RelativePointer,
  baseProps: ActiveTooltipProps,
  layout: LayoutType,
  tooltipTicks: ReadonlyArray<TickItem> | undefined,
  orderedTooltipTicks: ReadonlyArray<TickItem> | undefined,
): ActiveTooltipProps {
  if ((layout !== 'horizontal' && layout !== 'vertical') || tooltipTicks == null || orderedTooltipTicks == null) {
    return baseProps;
  }
  const baseIndex = Number(baseProps.activeIndex);
  if (!Number.isInteger(baseIndex) || baseIndex < 0) {
    return baseProps;
  }
  const baseTick = tooltipTicks.find(tick => tick.index === baseIndex);
  if (!baseTick) {
    return baseProps;
  }
  const tiedTicks = orderedTooltipTicks.filter(
    tick => Math.abs(tick.coordinate - baseTick.coordinate) <= COORDINATE_TIE_EPSILON,
  );
  if (tiedTicks.length <= 1) {
    return baseProps;
  }

  const displayedData = selectTooltipDisplayedData(state);
  const visibleItems = selectUnfilteredCartesianItems(state).filter(item => !item.isPanorama && !item.hide);
  if (displayedData.length === 0 || visibleItems.length === 0) {
    return baseProps;
  }

  const crossAxisType = layout === 'horizontal' ? 'yAxis' : 'xAxis';
  const pointerCrossCoordinate = layout === 'horizontal' ? chartPointer.relativeY : chartPointer.relativeX;
  const { chartData } = selectChartDataState(state);

  let bestTick: TickItem | undefined;
  let minDistance = Infinity;

  for (const tick of tiedTicks) {
    const entry = displayedData[tick.index];
    if (entry == null) {
      continue;
    }
    let tickDistance = Infinity;
    for (const item of visibleItems) {
      if (!itemOwnsEntry(item, entry, chartData)) {
        continue;
      }
      const crossAxisId = crossAxisType === 'yAxis' ? item.yAxisId : item.xAxisId;
      const crossScale = selectAxisScale(state, crossAxisType, crossAxisId, false);
      const crossAxis = selectBaseAxis(state, crossAxisType, crossAxisId);
      const dataKey = item.dataKey ?? crossAxis?.dataKey;
      if (crossScale == null || dataKey == null) {
        continue;
      }
      const rawValue = getValueByDataKey<unknown, unknown>(entry, dataKey);
      const dist = getDistanceToScaledValue(rawValue, pointerCrossCoordinate, val => crossScale.map(val));
      if (dist != null && dist < tickDistance) {
        tickDistance = dist;
      }
    }
    if (tickDistance < minDistance) {
      minDistance = tickDistance;
      bestTick = tick;
    }
  }

  if (bestTick == null || bestTick.index === baseIndex) {
    return baseProps;
  }

  return {
    activeIndex: String(bestTick.index),
    activeCoordinate: getActiveCartesianCoordinate(layout, tooltipTicks, bestTick.index, chartPointer),
  };
}

export const selectActivePropsFromChartPointer = (
  state: RechartsRootState,
  chartPointer: RelativePointer,
): ActiveTooltipProps | undefined => {
  const baseProps = selectCoreActivePropsFromChartPointer(state, chartPointer);
  if (!baseProps) {
    return baseProps;
  }
  const cached = resolvedTiedActivePropsCache.get(baseProps);
  if (cached && cached.state === state) {
    return cached.result;
  }
  const result = resolveTiedCartesianActiveProps(
    state,
    chartPointer,
    baseProps,
    selectChartLayout(state),
    selectTooltipAxisTicks(state),
    selectOrderedTooltipTicks(state),
  );
  resolvedTiedActivePropsCache.set(baseProps, { state, result });
  return result;
};
