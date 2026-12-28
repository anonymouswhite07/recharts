import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { Area, AreaChart, Line, LineChart, Tooltip, XAxis, YAxis } from '../../../src';
import { mockGetBoundingClientRect } from '../../helper/mockGetBoundingClientRect';
import { expectTooltipPayload, showTooltipOnCoordinate } from './tooltipTestHelpers';
import { areaChartMouseHoverTooltipSelector, lineChartMouseHoverTooltipSelector } from './tooltipMouseHoverSelectors';

describe('Tooltip on points sharing a vertical or horizontal line (issue #2447)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGetBoundingClientRect({ width: 500, height: 300 });
    return () => {
      vi.useRealTimers();
    };
  });

  it('shows tooltip for every point on a vertical line in a LineChart, including points between highest and lowest', () => {
    const data = [
      { x: 0, y: 0 },
      { x: 1, y: 10 },
      { x: 1, y: 20 },
      { x: 1, y: 30 },
      { x: 2, y: 40 },
    ];
    const { container } = render(
      <LineChart width={500} height={300} data={data}>
        <XAxis dataKey="x" type="number" />
        <YAxis />
        <Tooltip />
        <Line dataKey="y" isAnimationActive={false} />
      </LineChart>,
    );

    const dots = container.querySelectorAll('.recharts-line-dot');
    expect(dots).toHaveLength(5);

    const bottomDot = {
      x: Number(dots[1]?.getAttribute('cx')),
      y: Number(dots[1]?.getAttribute('cy')),
    };
    const middleDot = {
      x: Number(dots[2]?.getAttribute('cx')),
      y: Number(dots[2]?.getAttribute('cy')),
    };
    const topDot = {
      x: Number(dots[3]?.getAttribute('cx')),
      y: Number(dots[3]?.getAttribute('cy')),
    };

    expect(bottomDot.x).toBe(middleDot.x);
    expect(middleDot.x).toBe(topDot.x);
    expect(topDot.y).toBeLessThan(middleDot.y);
    expect(middleDot.y).toBeLessThan(bottomDot.y);

    showTooltipOnCoordinate(container, lineChartMouseHoverTooltipSelector, {
      clientX: bottomDot.x,
      clientY: bottomDot.y,
    });
    expectTooltipPayload(container, '1', ['y : 10']);

    showTooltipOnCoordinate(container, lineChartMouseHoverTooltipSelector, {
      clientX: middleDot.x,
      clientY: middleDot.y,
    });
    expectTooltipPayload(container, '1', ['y : 20']);
    const activeDot = container.querySelector('.recharts-active-dot circle');
    expect(Number(activeDot?.getAttribute('cx'))).toBeCloseTo(middleDot.x, 2);
    expect(Number(activeDot?.getAttribute('cy'))).toBeCloseTo(middleDot.y, 2);

    showTooltipOnCoordinate(container, lineChartMouseHoverTooltipSelector, {
      clientX: middleDot.x + 5,
      clientY: middleDot.y,
    });
    expectTooltipPayload(container, '1', ['y : 20']);

    showTooltipOnCoordinate(container, lineChartMouseHoverTooltipSelector, {
      clientX: topDot.x - 5,
      clientY: topDot.y,
    });
    expectTooltipPayload(container, '1', ['y : 30']);
  });

  it('shows tooltip for middle points when all data points lie on a single vertical line', () => {
    const data = [
      { x: 5, y: 10 },
      { x: 5, y: 25 },
      { x: 5, y: 50 },
    ];
    const { container } = render(
      <AreaChart width={500} height={300} data={data}>
        <XAxis dataKey="x" type="number" domain={[0, 10]} />
        <YAxis />
        <Tooltip />
        <Area dot dataKey="y" isAnimationActive={false} />
      </AreaChart>,
    );

    const dots = container.querySelectorAll('.recharts-area-dot');
    expect(dots).toHaveLength(3);

    const middleDot = {
      x: Number(dots[1]?.getAttribute('cx')),
      y: Number(dots[1]?.getAttribute('cy')),
    };

    showTooltipOnCoordinate(container, areaChartMouseHoverTooltipSelector, {
      clientX: middleDot.x,
      clientY: middleDot.y,
    });
    expectTooltipPayload(container, '5', ['y : 25']);
  });

  it('shows tooltip for middle points on a horizontal line in a vertical LineChart', () => {
    const data = [
      { x: 0, y: 0 },
      { x: 10, y: 1 },
      { x: 20, y: 1 },
      { x: 30, y: 1 },
      { x: 40, y: 2 },
    ];
    const { container } = render(
      <LineChart layout="vertical" width={500} height={300} data={data}>
        <XAxis type="number" />
        <YAxis dataKey="y" type="number" />
        <Tooltip />
        <Line dataKey="x" isAnimationActive={false} />
      </LineChart>,
    );

    const dots = container.querySelectorAll('.recharts-line-dot');
    expect(dots).toHaveLength(5);

    const middleDot = {
      x: Number(dots[2]?.getAttribute('cx')),
      y: Number(dots[2]?.getAttribute('cy')),
    };

    showTooltipOnCoordinate(container, lineChartMouseHoverTooltipSelector, {
      clientX: middleDot.x,
      clientY: middleDot.y,
    });
    expectTooltipPayload(container, '1', ['x : 20']);
  });
});
