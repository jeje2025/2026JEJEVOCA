import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Printer, CheckCircle, Circle } from 'lucide-react';

interface PDFPrintScreenProps {
  onBack: () => void;
}

interface PrintOption {
  id: string;
  title: string;
  description: string;
}

const printOptions: PrintOption[] = [
  {
    id: 'word-list',
    title: '풀버전 단어장',
    description: '전체 단어와 뜻을 목록 형태로 인쇄'
  },
  {
    id: 'word-cards',
    title: '간단버전 단어장',
    description: '앞면 단어, 뒷면 뜻으로 구성된 카드'
  },
  {
    id: 'detailed-study',
    title: '표버전 단어장',
    description: '단어, 뜻, 예문, 어원 포함'
  },
  {
    id: 'quiz-sheet',
    title: '테스트지',
    description: '빈칸 채우기 형태의 퀴즈'
  }
];

export function PDFPrintScreen({ onBack }: PDFPrintScreenProps) {
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);

  const toggleOption = (id: string) => {
    setSelectedOptions(prev => 
      prev.includes(id) 
        ? prev.filter(optId => optId !== id)
        : [...prev, id]
    );
  };

  const handlePrint = () => {
    if (selectedOptions.length === 0) {
      // TODO: Show toast notification
      console.log('최소 1개 이상 선택해주세요');
      return;
    }
    
    // TODO: Implement PDF generation and print
    console.log('Printing:', selectedOptions);
  };

  return (
    <div className="h-full flex flex-col bg-gradient-to-b from-[#D4C5FF] to-[#E5D9FF]">
      {/* Header */}
      <div className="sticky top-0 z-40 backdrop-blur-lg" style={{ background: 'transparent' }}>
        <div className="flex items-center justify-between p-4">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onBack}
            className="w-12 h-12 bg-white/40 backdrop-blur-sm rounded-full flex items-center justify-center shadow-md"
          >
            <ArrowLeft className="w-5 h-5 text-[#091A7A]" />
          </motion.button>

          <div className="flex flex-col items-center">
            <h1 className="text-[#091A7A]" style={{ fontSize: '18px', fontWeight: 600 }}>
              PDF 인쇄
            </h1>
            <p className="text-[#6B7280]" style={{ fontSize: '12px', fontWeight: 500 }}>
              인쇄할 형식을 선택하세요
            </p>
          </div>

          <div className="w-12 h-12" />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto scrollbar-hide px-4 pt-6 pb-28">
        <div className="max-w-md mx-auto space-y-3">
          {printOptions.map((option) => {
            const isSelected = selectedOptions.includes(option.id);
            
            return (
              <motion.button
                key={option.id}
                whileTap={{ scale: 0.98 }}
                onClick={() => toggleOption(option.id)}
                className={`w-full p-4 bg-white/90 backdrop-blur-lg rounded-2xl border-2 shadow-lg transition-all ${
                  isSelected 
                    ? 'border-[#491B6D] shadow-xl' 
                    : 'border-white/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Checkbox */}
                  <div className="flex-shrink-0 pt-0.5">
                    {isSelected ? (
                      <CheckCircle className="w-6 h-6 text-[#491B6D]" />
                    ) : (
                      <Circle className="w-6 h-6 text-[#9CA3AF]" />
                    )}
                  </div>

                  {/* Text Content */}
                  <div className="flex-1 text-left">
                    <h3 
                      className={`mb-1 ${
                        isSelected ? 'text-[#491B6D]' : 'text-[#091A7A]'
                      }`}
                      style={{ fontSize: '16px', fontWeight: 600 }}
                    >
                      {option.title}
                    </h3>
                    <p 
                      className="text-[#6B7280]"
                      style={{ fontSize: '13px', fontWeight: 400 }}
                    >
                      {option.description}
                    </p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Bottom Print Button */}
      <div className="fixed bottom-0 left-0 right-0 pb-safe bg-gradient-to-t from-[#E5D9FF] via-[#E5D9FF] to-transparent pt-6 pb-8">
        <div className="px-4">
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={handlePrint}
            disabled={selectedOptions.length === 0}
            className={`w-full py-4 rounded-2xl shadow-xl flex items-center justify-center gap-2 ${
              selectedOptions.length === 0
                ? 'bg-gray-300 opacity-50 cursor-not-allowed'
                : 'bg-gradient-to-br from-[#7C3AED] to-[#A78BFA]'
            }`}
          >
            <Printer className="w-5 h-5 text-white" />
            <span className="text-white" style={{ fontSize: '16px', fontWeight: 600 }}>
              {selectedOptions.length === 0 
                ? '인쇄할 형식을 선택하세요'
                : `${selectedOptions.length}개 형식 인쇄하기`
              }
            </span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}