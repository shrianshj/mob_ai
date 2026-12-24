var weightSlider = document.getElementById("weightSlider");
var gAInput = document.getElementById("gA");
var hAInput = document.getElementById("hA");
var gBInput = document.getElementById("gB");
var hBInput = document.getElementById("hB");

function update() {
  var w = Number(weightSlider.value);
  var gA = Number(gAInput.value);
  var hA = Number(hAInput.value);
  var gB = Number(gBInput.value);
  var hB = Number(hBInput.value);

  var fA = gA + w * hA;
  var fB = gB + w * hB;

  document.getElementById("weightValue").innerHTML = w.toFixed(1) + "&times;";
  document.getElementById("gAValue").innerHTML = gA;
  document.getElementById("hAValue").innerHTML = hA;
  document.getElementById("gBValue").innerHTML = gB;
  document.getElementById("hBValue").innerHTML = hB;
  document.getElementById("fA").innerHTML = fA.toFixed(1);
  document.getElementById("fB").innerHTML = fB.toFixed(1);

  var cardA = document.getElementById("candidateA");
  var cardB = document.getElementById("candidateB");
  var winnerText = document.getElementById("winner");

  cardA.classList.remove("is-winner");
  cardB.classList.remove("is-winner");

  if (Math.abs(fA - fB) < 0.00001) {
    winnerText.innerHTML = "The scores are tied at " + fA.toFixed(1) + ". Neither candidate has priority over the other by f-score.";
  } else if (fA < fB) {
    cardA.classList.add("is-winner");
    winnerText.innerHTML = "Candidate A has the lower f-score (" + fA.toFixed(1) + " vs. " + fB.toFixed(1) + "), so it would be inspected first.";
  } else {
    cardB.classList.add("is-winner");
    winnerText.innerHTML = "Candidate B has the lower f-score (" + fB.toFixed(1) + " vs. " + fA.toFixed(1) + "), so it would be inspected first.";
  }
}

weightSlider.oninput = update;
gAInput.oninput = update;
hAInput.oninput = update;
gBInput.oninput = update;
hBInput.oninput = update;

update();