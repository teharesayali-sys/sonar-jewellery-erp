import React, { useState } from 'react';
import { api } from '../../services/api';
import { Product } from '../../types';
import { Bot, Send, X, ArrowRight } from 'lucide-react';

interface AIShoppingAssistantModalProps {
  shopSlug: string;
  shopName: string;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (prod: Product) => void;
}

export const AIShoppingAssistantModal: React.FC<AIShoppingAssistantModalProps> = ({
  shopSlug,
  shopName,
  products,
  onClose,
  onSelectProduct,
}) => {
  const [messages, setMessages] = useState<
    Array<{
      sender: 'user' | 'assistant';
      text: string;
      suggestedProducts?: Product[];
    }>
  >([
    {
      sender: 'assistant',
      text: `Namaste! Welcome to ${shopName}. Tell me your occasion, metal preference, or budget and I will suggest matching showroom pieces.`,
    },
  ]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const QUICK_PROMPTS = [
    'I need a wedding bridal necklace under ₹4 Lakh.',
    'Show me 925 silver filigree bangles for gifting.',
    'Looking for a solitaire diamond ring in platinum.',
    'Do you have 22K antique temple jewellery?',
  ];

  const handleSend = async (text: string) => {
    if (!text.trim() || sending) return;

    const newMsgs = [...messages, { sender: 'user' as const, text }];
    setMessages(newMsgs);
    setInput('');
    setSending(true);

    const lower = text.toLowerCase();
    const available = products.filter((p) => p.status === 'available');
    let matches: Product[] = [];
    if (lower.includes('silver') || lower.includes('bangle') || lower.includes('gift')) {
      matches = available.filter((p) => p.category === 'silver');
    } else if (lower.includes('diamond') || lower.includes('ring') || lower.includes('solitaire') || lower.includes('platinum')) {
      matches = available.filter((p) => p.category === 'diamond' || p.category === 'platinum');
    } else if (lower.includes('temple') || lower.includes('antique') || lower.includes('nakshi')) {
      matches = available.filter((p) => p.collection === 'Temple' || p.category === 'gold');
    } else {
      matches = available.slice(0, 2);
    }

    let replyText = '';
    try {
      const res = await api.askPublicStoreAssistant(shopSlug, text);
      replyText = res.reply;
    } catch {
      replyText =
        matches.length > 0
          ? `Here are matching pieces available in ${shopName} that you can book for an in-store viewing:`
          : `Browse our showroom vault above or book a showroom consultation at ${shopName} for personalized designs.`;
    }

    setMessages([
      ...newMsgs,
      {
        sender: 'assistant',
        text: replyText,
        suggestedProducts: matches.slice(0, 2),
      },
    ]);
    setSending(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050506]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[85vh] overflow-hidden border border-[#E6E1D6] text-xs flex flex-col justify-between">
        <div className="flex items-center justify-between p-4 border-b border-[#282830] bg-[#0B0B0D] text-[#FAF7F0]">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-sm font-bold font-display text-[#FAF7F0]">
                {shopName} Concierge
              </h3>
              <p className="text-[10px] text-[#C8C2B8]">Live showroom catalog assistant</p>
            </div>
          </div>
          <button onClick={onClose} className="text-[#A8A095] hover:text-[#FAF7F0] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 flex-1 flex flex-col justify-between overflow-hidden">

        <div className="space-y-3 flex-1 overflow-y-auto max-h-[380px] pr-1">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-xl p-3 text-xs leading-relaxed space-y-2 ${
                  m.sender === 'user'
                    ? 'bg-stone-900 text-white rounded-tr-xs'
                    : 'bg-stone-50 text-stone-800 border border-stone-200 rounded-tl-xs'
                }`}
              >
                <p>{m.text}</p>

                {m.suggestedProducts && m.suggestedProducts.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {m.suggestedProducts.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => {
                          onSelectProduct(p);
                          onClose();
                        }}
                        className="bg-white p-2 rounded-lg border border-stone-200 hover:border-amber-400 cursor-pointer flex items-center gap-2.5 shadow-xs"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 object-cover rounded shrink-0"
                        />
                        <div className="overflow-hidden flex-1">
                          <div className="font-semibold text-stone-900 truncate">{p.name}</div>
                          <div className="text-[10px] text-stone-500 font-mono">
                            {p.purity} · ₹{(p.sellingPrice || 0).toLocaleString('en-IN')}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {QUICK_PROMPTS.map((qp, i) => (
            <button
              key={i}
              onClick={() => handleSend(qp)}
              className="text-[11px] bg-stone-100 hover:bg-amber-50 text-stone-700 hover:text-amber-900 border border-stone-200 rounded-md px-2 py-1 cursor-pointer transition-colors"
            >
              {qp}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-stone-200"
        >
          <input
            type="text"
            placeholder="Type your budget, occasion, or style preference..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="flex-1 bg-stone-50 border border-stone-300 rounded-lg px-3 py-2 text-xs font-medium text-stone-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="p-2 sonar-btn-gold disabled:opacity-40 rounded-lg cursor-pointer shadow-xs"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
        </div>
      </div>
    </div>
  );
};
