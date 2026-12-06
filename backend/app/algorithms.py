FACTORS = ('ENRG','AFFIL','CROWD','TALK','ROAM','MOVE','GAMES')
ACTION_SCORE = {'LOVE': 88, 'UP': 62, 'DOWN': 38, 'HARD_PASS': 12}

def vibe_name(scores: dict[str, float]) -> str:
    first = max(FACTORS, key=lambda f: abs(scores.get(f, 50)-50))
    distance = abs(scores.get(first, 50)-50)
    candidates = [f for f in FACTORS if f != first and abs(scores.get(f, 50)-50) >= 25 and abs(scores.get(f, 50)-50) >= distance-15]
    second = max(candidates, key=lambda f: abs(scores.get(f, 50)-50), default=None)
    # Keep server-generated labels inside the locked public vocabulary.
    first_words = {'ENRG':('Slow-Burner','Climber'),'AFFIL':('Insider','Mingler'),'CROWD':('Sitter','Noise-Seeker'),'TALK':('Sitter','Table-Talker'),'ROAM':('Sitter','Wildcard'),'MOVE':('Sitter','Floor-Filler'),'GAMES':('Sitter','Mingler')}
    second_words = first_words
    pole = lambda f: 1 if scores.get(f,50) >= 50 else 0
    return first_words[first][pole(first)] if not second else f"{first_words[first][pole(first)]} {second_words[second][pole(second)]}"
