"""Small text clean-ups shared by import_zim.py and build_wiki_cards.py."""
import re

# Some wiki templates did not render when the ZIM was made and show up as bare names such as
# "Template:Romnum" or "(Template:Nee Robinson)". Fix the ones we can and drop the rest.
_NEE = re.compile(r'\(Template:Nee ([^)<]*)\)')
_EMPTY_LI = re.compile(r'<li>\s*Template:[^<]*</li>\s*')
_EMPTY_LIST = re.compile(r'<(ul|ol)>\s*</\1>\s*')
_TOKEN = re.compile(r'[ \t]?Template:[^\s<.,;:)]+')


def clean_templates(text):
    if 'Template:' not in text:
        return text
    text = _NEE.sub(r'(née \1)', text)
    text = _EMPTY_LI.sub('', text)
    text = _EMPTY_LIST.sub('', text)
    return _TOKEN.sub('', text)
