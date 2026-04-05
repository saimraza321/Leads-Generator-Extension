import os
import time
import json
import random
import urllib.parse
from flask import Flask, request, jsonify
from flask_cors import CORS

# Selenium Imports
from selenium import webdriver
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from webdriver_manager.chrome import ChromeDriverManager

# Groq Import
from openai import OpenAI
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
client = OpenAI(
    api_key=GROQ_API_KEY,
    base_url="https://api.groq.com/openai/v1",
)

app = Flask(__name__)
CORS(app)

def generate_ai_message(name, category, address):
    print(f"[*] Generating AI message via Groq for: {name}...")
    try:
        system_prompt = (
            "You are a professional freelance web developer based in Dubai. "
            "Your goal is to write a detailed, highly persuasive, and warm WhatsApp message to a business owner. "
            "They do NOT have a website yet. Use the following structure:\n"
            "1. Friendly greeting with business name and a sincere compliment on their work/business.\n"
            "2. Mention you noticed they don't have a website yet and explain why this is a massive 'missed opportunity' in Dubai specifically (most people search online before visiting).\n"
            "3. Briefly introduce yourself as a local freelance dev who makes this process affordable and simple.\n"
            "4. Use bullet points (checkmarks) to hit these key benefits: Professional design, Mobile friendly, Ready in days, Very affordable price.\n"
            "5. End with a low-pressure call to action (e.g., 'open for a quick 5-minute chat?').\n"
            "Use relevant emojis (👋, 🙌, ✨, 🚀, 😊) and keep it professional but very friendly. "
            "IMPORTANT: Do NOT use placeholders. Write the final complete message. Be specific to their business category if possible."
        )
        
        user_prompt = f"Business Name: {name}\nCategory: {category}\nLocation: {address if address else 'Dubai'}"
        
        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile", # Updated model name
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.7,
        )
        return completion.choices[0].message.content.strip()
    except Exception as e:
        print(f"[!] Groq API Error: {str(e)}. Using fallback template.")
        return None

class WhatsAppBot:
    def __init__(self):
        self.driver = None
        self.wait = None

    def start_browser(self):
        if self.driver:
            try:
                self.driver.title
                return
            except:
                self.driver = None

        print("[*] Starting Chrome for WhatsApp Automation...")
        chrome_options = Options()
        
        base_dir = os.path.dirname(os.path.abspath(__file__))
        data_dir = os.path.join(base_dir, "chrome_data")
        if not os.path.exists(data_dir):
            os.makedirs(data_dir)
            
        chrome_options.add_argument(f"--user-data-dir={data_dir}")
        chrome_options.add_argument("--profile-directory=Default")
        chrome_options.add_argument("--disable-gpu")
        chrome_options.add_argument("--no-sandbox")
        chrome_options.add_argument("--disable-dev-shm-usage")
        
        service = Service(ChromeDriverManager().install())
        self.driver = webdriver.Chrome(service=service, options=chrome_options)
        self.wait = WebDriverWait(self.driver, 60)
        
        print("[*] Navigating to WhatsApp Web...")
        self.driver.get("https://web.whatsapp.com")
        
        try:
            self.wait.until(EC.presence_of_element_located((By.XPATH, '//div[@contenteditable="true"][@data-tab="3"] | //div[@id="pane-side"] | //canvas')))
            print("[√] WhatsApp Web elements detected.")
        except Exception as e:
            print("[!] Could not confirm login state. Please check the browser.")

    def send_message(self, phone, message):
        if not self.driver:
            self.start_browser()

        print(f"[+] Navigating to: {phone}")
        encoded_message = urllib.parse.quote(message)
        url = f"https://web.whatsapp.com/send?phone={phone}&text={encoded_message}"
        
        self.driver.get(url)
        
        try:
            # 1. Check for "Invalid Number" popup immediately
            print("[*] Checking for invalid number popup or chat load...")
            time.sleep(3) # Small initial wait
            
            # Look for either the input box OR the error message
            try:
                # Use a shorter wait for the invalid number check
                WebDriverWait(self.driver, 15).until(
                    EC.presence_of_element_located((By.XPATH, '//div[@contenteditable="true"][@data-tab="10"] | //div[contains(text(), "Phone number shared via url is invalid")]'))
                )
            except:
                pass

            # Check if Error Message exists
            if "Phone number shared via url is invalid" in self.driver.page_source:
                print(f"[!] Invalid number detected for {phone}. Skipping.")
                return False

            # 2. Wait for the chat to load (the text area needs to appear)
            print("[*] Waiting for input box...")
            input_box = self.wait.until(EC.presence_of_element_located((By.XPATH, '//div[@contenteditable="true"][@data-tab="10"]')))
            
            # 3. Add extra delay for safety (WhatsApp takes time to parse the URL message)
            time.sleep(random.uniform(7, 10))
            
            # 4. Attempt to find the Send button
            print("[*] Detecting Send button...")
            send_selectors = [
                '//span[@data-icon="send"]',
                '//button[@data-testid="compose-btn-send"]',
                '//span[@data-testid="send"]'
            ]
            
            send_btn = None
            for selector in send_selectors:
                try:
                    send_btn = self.driver.find_element(By.XPATH, selector)
                    if send_btn: break
                except: continue

            # 5. Send
            if send_btn:
                send_btn.click()
                print("[√] Clicked send button.")
            else:
                print("[!] Send button not found. Using ENTER fallback.")
                input_box.send_keys(Keys.ENTER)
                
            time.sleep(random.uniform(5, 7))
            return True
        except Exception as e:
            print(f"[!] Error in send_message: {str(e)}")
            return False

bot = WhatsAppBot()

@app.route('/send-whatsapp', methods=['POST'])
def send_whatsapp():
    data = request.json
    leads = data.get('leads', [])
    fallback_template = data.get('template', "Hi {name}, I noticed your business doesn't have a website yet. I'd love to help!")

    if not leads:
        return jsonify({"status": "error", "message": "No leads provided"}), 400

    try:
        bot.start_browser()
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

    successful = 0
    failed = 0

    for lead in leads:
        name = lead.get('name', 'Valued Customer')
        phone = lead.get('phone', '')
        category = lead.get('category', '')
        address = lead.get('address', '')

        if not phone:
            failed += 1
            continue

        # Format Phone
        clean_phone = phone.replace(" ", "").replace("-", "")
        if clean_phone.startswith('0'):
            prefix = '92' if clean_phone.startswith('03') else '971'
            clean_phone = prefix + clean_phone[1:]
        elif clean_phone.startswith('+'):
            clean_phone = clean_phone[1:]

        # 1. GENERATE AI MESSAGE
        message = generate_ai_message(name, category, address)
        
        # 2. FALLBACK
        if not message:
            message = fallback_template.format(name=name, business=name)

        # 3. SEND
        if bot.send_message(clean_phone, message):
            successful += 1
            print(f"[√] Message sent to {name}")
            time.sleep(random.uniform(5, 10))
        else:
            print(f"[!] Message FAILED for {name}")
            failed += 1

    return jsonify({
        "status": "success", 
        "details": {"successful": successful, "failed": failed}
    })

if __name__ == '__main__':
    app.run(port=5000, threaded=False)
