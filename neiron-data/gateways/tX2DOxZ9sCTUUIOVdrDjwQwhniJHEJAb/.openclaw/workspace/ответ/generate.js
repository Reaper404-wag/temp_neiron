const docx = require("docx");
const fs = require("fs");
const path = require("path");

const {
  Document, Paragraph, TextRun, AlignmentType, TabStopPosition, TabStopType,
  Header, Footer, PageNumber, NumberFormat, BorderStyle, Table, TableRow, TableCell,
  WidthType, HeadingLevel, SectionType, PageOrientation
} = docx;

async function main() {
  const doc = new Document({
    sections: [{
      properties: {
        page: {
          margin: {
            top: 1134, // ~2cm
            bottom: 1134,
            left: 1701, // ~3cm
            right: 850, // ~1.5cm
          }
        }
      },
      children: [
        // Header - sender info
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "В Федеральное государственное бюджетное учреждение",
              size: 24, // 12pt
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "«Федеральный институт промышленной собственности»",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "(ФИПС)",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "Бережковская наб. 30, корп. 1,",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: "Москва, Г-59, ГСП-3, 125993",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // Reference line
        new Paragraph({
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: "На № 25 Р 0023351/2025506280 от 18.03.2026",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // From
        new Paragraph({
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "От заявителя: ",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
            new TextRun({
              text: "Федеральное государственное бюджетное образовательное учреждение высшего образования «Кубанский государственный технологический университет»",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "Адрес: 350072, г. Краснодар, ул. Московская, 2",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: "Заявка № 2025506280/49 от 20.11.2025",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // Title
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 200, after: 200 },
          children: [
            new TextRun({
              text: "МНЕНИЕ ЗАЯВИТЕЛЯ",
              size: 28, // 14pt
              font: "Times New Roman",
              bold: true,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 300 },
          children: [
            new TextRun({
              text: "на доводы экспертизы по существу заявки на промышленный образец",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 300 },
          children: [
            new TextRun({
              text: "«Портативная ретинальная фундус-камера»",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
          ],
        }),

        // Greeting
        new Paragraph({
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: "Уважаемые эксперты!",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // Body text
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "В ответ на запрос экспертизы по существу от 18.03.2026 № 25 Р 0023351/2025506280 по заявке № 2025506280/49 на промышленный образец «Портативная ретинальная фундус-камера» сообщаем следующее.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "Заявитель ознакомился с доводами экспертизы, изложенными в запросе, и ",
              size: 24,
              font: "Times New Roman",
            }),
            new TextRun({
              text: "соглашается",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
            new TextRun({
              text: " с замечанием о наличии на изображениях промышленного образца (фиг. 3, 4) изобразительного элемента, производящего общее впечатление, сходное с товарным знаком по свидетельству № 1079111 (дата приоритета 12.03.2024), правообладателем которого является ООО «Пространство интеллектуальных решений».",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "В целях устранения указанного несоответствия условиям патентоспособности, предусмотренным подпунктом 2 пункта 5 статьи 1352 Гражданского кодекса Российской Федерации, заявитель представляет ",
              size: 24,
              font: "Times New Roman",
            }),
            new TextRun({
              text: "исправленные изображения промышленного образца",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
            new TextRun({
              text: ", на которых указанный изобразительный элемент, сходный с товарным знаком № 1079111, ",
              size: 24,
              font: "Times New Roman",
            }),
            new TextRun({
              text: "удалён",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
            new TextRun({
              text: ".",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "Внесённые изменения касаются исключительно удаления спорного изобразительного элемента с изображений и не изменяют заявку на промышленный образец по существу в соответствии с пунктом 3 статьи 1378 Гражданского кодекса Российской Федерации. Существенные признаки промышленного образца, определяющие его внешний вид, остаются неизменными.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 120 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "Заявитель полагает, что после внесённых изменений заявленный промышленный образец «Портативная ретинальная фундус-камера» соответствует условиям патентоспособности, установленным статьёй 1352 Гражданского кодекса Российской Федерации, и просит продолжить рассмотрение заявки с учётом представленных исправленных материалов.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // Appendix
        new Paragraph({
          spacing: { before: 300, after: 120 },
          children: [
            new TextRun({
              text: "Приложение:",
              size: 24,
              font: "Times New Roman",
              bold: true,
            }),
          ],
        }),

        new Paragraph({
          spacing: { after: 60 },
          indent: { firstLine: 720 },
          children: [
            new TextRun({
              text: "1. Исправленные изображения промышленного образца (фиг. 3, 4) — на ___ л.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        // Signature block
        new Paragraph({
          spacing: { before: 600, after: 0 },
          children: [
            new TextRun({
              text: "От имени заявителя:",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          spacing: { before: 400, after: 0 },
          children: [
            new TextRun({
              text: "Начальник отдела патентной",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 0 },
          children: [
            new TextRun({
              text: "и изобретательской работы                     _________________          Лагерев И.А.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),
        new Paragraph({
          spacing: { after: 0 },
          indent: { left: 4320 },
          children: [
            new TextRun({
              text: "                                         (подпись)",
              size: 20,
              font: "Times New Roman",
              italics: true,
            }),
          ],
        }),

        new Paragraph({
          spacing: { before: 300, after: 0 },
          children: [
            new TextRun({
              text: "«____» _________________ 2026 г.",
              size: 24,
              font: "Times New Roman",
            }),
          ],
        }),

        new Paragraph({
          spacing: { before: 200 },
          children: [
            new TextRun({
              text: "М.П.",
              size: 24,
              font: "Times New Roman",
              italics: true,
            }),
          ],
        }),
      ],
    }],
  });

  const buffer = await docx.Packer.toBuffer(doc);
  fs.writeFileSync(path.join(__dirname, "Ответ_на_запрос_ФИПС_2025506280.docx"), buffer);
  console.log("Done: Ответ_на_запрос_ФИПС_2025506280.docx");
}

main().catch(console.error);
