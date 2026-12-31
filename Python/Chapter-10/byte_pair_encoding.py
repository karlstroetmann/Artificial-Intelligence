'''
This module contains the functions that have been developed in the notebook
01-Byte-Pair-Encoding.ipynb.  They are explained in that notebook.
'''
import regex

Symbol = str
Word   = tuple[Symbol, ...]
Pair   = tuple[Symbol, Symbol]

def get_pairs(word: Word) -> set[Pair]:
    'Compute the set of all pairs of adjacent symbols in word.'
    n = len(word)
    return { (word[i], word[i+1]) for i in range(n - 1) }

def merge_pair(word: Word, pair: Pair) -> Word:
    'Merge all occurrences of pair in word into a single symbol.'
    Result: list[Symbol] = []
    i = 0
    while i < len(word):
        if word[i:i+2] == pair:
            Result.append(word[i] + word[i+1])
            i += 2
        else:
            Result.append(word[i])
            i += 1
    return tuple(Result)

WordCounts = dict[Word, int]

RankTable = dict[Pair, int]

def compute_ranks(Rules: list[Pair]) -> RankTable:
    'Map every merge rule to its position in the list Rules.'
    return { pair: rank for rank, pair in enumerate(Rules) }

def best_pair(word: Word, Ranks: RankTable) -> Pair | None:
    'Return the pair in word that has the smallest rank.'
    Candidates = { pair for pair in get_pairs(word) if pair in Ranks }
    return min(Candidates, key=lambda pair: Ranks[pair], default=None)

def bpe(word: Word, Ranks: RankTable) -> Word:
    'Merge adjacent symbols of word until no merge rule is applicable.'
    while pair := best_pair(word, Ranks):
        word = merge_pair(word, pair)
    return word

Pattern = regex.compile(r'''
      's | 't | 're | 've | 'm | 'll | 'd  # endings of contractions
    | [ ]?\p{L}+                           # letters
    | [ ]?\p{N}+                           # numeric characters
    | [ ]?[^\s\p{L}\p{N}]+                 # anything but white space, letters, or numeric characters
    | \s+(?!\S)                            # white space, but not the last character before a word
    | \s                                   # single white space character, e.g. a line break
    ''', regex.VERBOSE)

def split_text(text: str) -> list[str]:
    'Split text into words, numbers, punctuation symbols, and white space.'
    return Pattern.findall(text)

def bytes_to_unicode() -> dict[int, str]:
    'Map every byte to a character that is either visible or a space.'
    Visible = [ *range(ord('!'), ord('~') + 1),
                *range(ord('¡'), ord('¬') + 1),
                *range(ord('®'), ord('ÿ') + 1)
              ]
    Others = [ b for b in range(256) if b not in Visible ]
    Table1 = { b: chr(b)       for b    in Visible }
    Table2 = { b: chr(256 + i) for i, b in enumerate(Others) }
    return Table1 | Table2 | { ord(' '): ' ' }

ByteToChar: dict[int, str] = bytes_to_unicode()
CharToByte: dict[str, int] = { c: b for b, c in ByteToChar.items() }

def to_word(piece: str) -> Word:
    'Convert the string piece into a tuple of symbols that represent its bytes.'
    return tuple(ByteToChar[b] for b in piece.encode('utf-8'))

def to_text(s: str) -> str:
    'Convert a string of characters representing bytes back into the original text.'
    return bytes(CharToByte[c] for c in s).decode('utf-8', errors='replace')

def count_words(text: str) -> WordCounts:
    'Count how often every word occurs in text.'
    Words: WordCounts = {}
    for piece in split_text(text):
        word        = to_word(piece)
        Words[word] = Words.get(word, 0) + 1
    return Words

Vocabulary = dict[Symbol, int]

def build_vocabulary(Rules: list[Pair]) -> Vocabulary:
    'Assign a unique token ID to every symbol that can be created by Rules.'
    Symbols = list(ByteToChar.values()) + [ x + y for x, y in Rules ]
    return { symbol: i for i, symbol in enumerate(Symbols) }

def encode(text: str, Ranks: RankTable, Vocab: Vocabulary) -> list[int]:
    'Transform text into a list of token IDs.'
    return [ Vocab[token] for piece in split_text(text)
                          for token in bpe(to_word(piece), Ranks)
           ]

def decode(TokenIDs: list[int], Vocab: Vocabulary) -> str:
    'Transform a list of token IDs back into a text.'
    Symbols = { i: symbol for symbol, i in Vocab.items() }
    return to_text(''.join(Symbols[i] for i in TokenIDs))

def tokenize(text: str, Ranks: RankTable, Vocab: Vocabulary) -> list[str]:
    'Split text into tokens and return these tokens as readable strings.'
    return [ decode([i], Vocab) for i in encode(text, Ranks, Vocab) ]

Index = dict[Pair, set[Word]]

def add_word(word: Word, n: int, Counts: dict[Pair, int], Where: Index) -> None:
    'Update Counts and Where if a word that occurs n times is added to the corpus.'
    for i in range(len(word) - 1):
        pair         = (word[i], word[i+1])
        Counts[pair] = Counts.get(pair, 0) + n
        Where.setdefault(pair, set()).add(word)

def remove_word(word: Word, n: int, Counts: dict[Pair, int], Where: Index) -> None:
    'Update Counts and Where if a word that occurs n times is removed from the corpus.'
    for i in range(len(word) - 1):
        pair          = (word[i], word[i+1])
        Counts[pair] -= n
        Where[pair].discard(word)
        if Counts[pair] == 0:
            del Counts[pair]
            del Where[pair]

def select_pair(Counts: dict[Pair, int]) -> Pair:
    'Return the pair with the highest count.  Ties are broken by comparing the pairs.'
    return max(Counts, key=lambda pair: (Counts[pair], pair))

def learn_rules_incremental(Words: WordCounts, k: int) -> list[Pair]:
    'Learn at most k merge rules from the corpus Words.'
    Words = Words.copy()
    Rules:  list[Pair]      = []
    Counts: dict[Pair, int] = {}
    Where:  Index           = {}
    for word, n in Words.items():
        add_word(word, n, Counts, Where)
    for _ in range(k):
        if Counts == {}:  # every word consists of a single symbol
            break
        pair = select_pair(Counts)
        for word in Where[pair].copy():
            n        = Words.pop(word)
            new_word = merge_pair(word, pair)
            remove_word(word, n, Counts, Where)
            add_word(new_word, n, Counts, Where)
            Words[new_word] = n
        Rules.append(pair)
    return Rules
