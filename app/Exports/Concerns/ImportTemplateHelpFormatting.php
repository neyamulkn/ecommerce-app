<?php

namespace App\Exports\Concerns;

use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

trait ImportTemplateHelpFormatting
{
    public function columnWidths(): array
    {
        return ['A' => 28, 'B' => 58, 'C' => 78];
    }

    public function styles(Worksheet $sheet): array
    {
        $sheet->freezePane('A2');
        $sheet->getStyle('A1:C'.$sheet->getHighestRow())->getAlignment()->setWrapText(true)->setVertical('top');
        for ($row = 2; $row <= $sheet->getHighestRow(); $row++) {
            $sheet->getRowDimension($row)->setRowHeight(48);
            if ($row % 2 === 0) {
                $sheet->getStyle('A'.$row.':C'.$row)->getFill()->setFillType('solid')->getStartColor()->setRGB('F1F5F9');
            }
        }
        $sheet->getRowDimension(1)->setRowHeight(28);

        return [1 => ['font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => '1E40AF']]]];
    }
}
